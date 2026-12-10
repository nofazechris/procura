import { eq } from "drizzle-orm";
import { z } from "zod";
import { recordAudit, supplierEvidence, withTenant } from "@procura/database";
import { anyCheckRun, checkResults, judgeRisk, RISK_LEVELS, type CheckResults, type SellerRisk } from "@procura/procurement";
import { ServiceError } from "@procura/shared";
import { serverEnv } from "../env";
import type { TenantAccess } from "../guard";
import { servConfigured, servGraph } from "./serv";
import { loadVerifiable } from "./verify";

const GraphRiskSchema = z.object({
  risk: z.enum(RISK_LEVELS),
  headline: z.string(),
  reasons: z.array(z.string()),
  next_steps: z.array(z.string()),
});

export const riskConfigured = (): boolean => servConfigured() && Boolean(serverEnv().SERV_RISK_GRAPH_ID);

const tenant = (access: TenantAccess) => ({ userId: access.userId, businessId: access.businessId });

/** The seller and the outcome of each check Procura has bought for it. Reads only. */
export async function riskInputs(access: TenantAccess, supplierId: string, now = new Date()) {
  return withTenant(tenant(access), async (tx) => {
    const supplier = await loadVerifiable(tx, access, supplierId);
    if (!supplier) throw new ServiceError("NOT_FOUND", "Supplier not found.", 404);
    const rows = await tx.select().from(supplierEvidence).where(eq(supplierEvidence.supplierId, supplierId));
    return {
      seller: { name: supplier.name.slice(0, 120), country: (supplier.countryCode ?? "").slice(0, 2).toUpperCase() },
      checks: checkResults(rows.map((e) => ({ evidenceData: e.evidenceData, verificationStatus: e.verificationStatus, expiresAt: e.expiresAt })), now),
    };
  });
}

export interface RiskAssessment extends SellerRisk { checks: CheckResults; runId: string | null }

/**
 * Sends the check outcomes to the SERV Graph and applies Procura's rules to its answer. It spends no
 * money from the wallet, changes nothing about the order, and is recorded in the audit trail.
 */
export async function assessSellerRisk(access: TenantAccess, supplierId: string): Promise<RiskAssessment> {
  const graphId = serverEnv().SERV_RISK_GRAPH_ID;
  if (!riskConfigured() || !graphId) throw new ServiceError("SERV_NOT_CONFIGURED", "The seller risk graph is not connected on this server.", 503);
  const input = await riskInputs(access, supplierId);
  if (!anyCheckRun(input.checks)) {
    throw new ServiceError("NOTHING_CHECKED", "Run at least one check on this seller first. There is nothing to rate yet.", 422);
  }
  const res = await servGraph({ graphId, input, schema: GraphRiskSchema });
  const risk = judgeRisk(res.data, input.checks);
  await withTenant(tenant(access), (tx) => recordAudit(tx, {
    businessId: access.businessId, actorType: "agent", actorId: access.userId, action: "agent.seller_risk_assessed",
    resourceType: "supplier", resourceId: supplierId,
    metadata: { graphId, runId: res.runId, usage: res.usage, checks: input.checks, graphRisk: res.data.risk, risk: risk.risk, raised: risk.raised, removed: risk.removed },
  }));
  return { ...risk, checks: input.checks, runId: res.runId };
}

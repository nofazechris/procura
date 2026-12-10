import { handle, ok, parseId } from "@/lib/api";
import { requireAccess } from "@/lib/guard";
import { limitPerHour } from "@/lib/server/rate-limit";
import { assessSellerRisk, riskConfigured, riskInputs } from "@/lib/server/risk";

export const runtime = "nodejs";
export const maxDuration = 90;

/** Whether a rating can be made, and what it would be based on. Reads only. */
export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id, "supplier id");
  const access = await requireAccess(req, "suppliers:read");
  const { checks } = await riskInputs(access, id);
  return ok({ configured: riskConfigured(), checks });
});

/** Runs the SERV Graph on this seller's check results. Advice only: nothing is approved or paid. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = parseId((await ctx.params).id, "supplier id");
  const access = await requireAccess(req, "suppliers:read");
  limitPerHour(`risk:${access.userId}`, 20);
  return ok(await assessSellerRisk(access, id));
});

import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@procura/database/schema";
import { migratedPglite } from "../helpers/pg";

/**
 * The seller risk graph, end to end against real Postgres as the restricted app role, with a fake SERV.
 * What must be true: only check outcomes leave the server, the graph cannot lower the risk, nothing is
 * sent when there is nothing to rate, and every rating is recorded.
 */

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CHECKED = "30000000-0000-4000-8000-000000000011";
const BARE = "30000000-0000-4000-8000-000000000012";
const MARKET = "30000000-0000-4000-8000-000000000013";
const access = { userId: "u-a", email: "a@x.test", name: "Alice", businessId: A, role: "owner" as const };

let pg: PGlite;
let db: PgliteDatabase<typeof schema>;
let risk: typeof import("../../apps/web/lib/server/risk");

const graphAnswer = (over: Record<string, unknown> = {}) => ({ risk: "medium", headline: "Registry record missing.", reasons: ["No registry record."], next_steps: ["Ask for documents."], ...over });
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "x-openserv-request-id": "run-1" } });
const responses = (answer: unknown) => reply({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(answer) }] }], usage: { input_tokens: 5, output_tokens: 7, total_tokens: 12 } });

beforeAll(async () => {
  process.env.DATABASE_URL = "postgres://x/y";
  process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-123456";
  process.env.SERV_API_KEY = "test-key";
  process.env.SERV_RISK_GRAPH_ID = "gr_test123";
  pg = await migratedPglite();
  db = drizzle(pg, { schema });
  (globalThis as { __procuraDb?: unknown }).__procuraDb = db;
  risk = await import("../../apps/web/lib/server/risk");
  await pg.exec(`
    INSERT INTO "user"(id, name, email) VALUES ('u-a','Alice','a@x.test');
    INSERT INTO businesses(id, name, slug, country_code, default_currency) VALUES ('${A}','Alice','alice','NG','USD');
    INSERT INTO business_members(business_id, user_id, role) VALUES ('${A}','u-a','owner');
    INSERT INTO suppliers(id, business_id, name, country_code, email, source_type) VALUES ('${CHECKED}','${A}','Ikeja Office Supply','ng','secret@ikeja.example','manual');
    INSERT INTO suppliers(id, business_id, name, source_type) VALUES ('${BARE}','${A}','Unchecked Traders','manual');
    INSERT INTO suppliers(id, business_id, name, source_type, external_ref) VALUES ('${MARKET}','${A}','Amazon picks','marketplace','amazon:cheapest');
    INSERT INTO supplier_evidence(business_id, supplier_id, evidence_type, source_name, evidence_data, verification_status, collected_at, expires_at) VALUES
      ('${A}','${CHECKED}','business_identity','sanctions','{"check":"sanctions","match_count":0,"summary":"private note"}','unverified',now(),now() + interval '30 days'),
      ('${A}','${CHECKED}','business_identity','registry','{"check":"registry","searched":"Ikeja Office Supply"}','unverified',now(),now() + interval '30 days');
    SET ROLE procura_app;
  `);
});
afterAll(async () => { (globalThis as { __procuraDb?: unknown }).__procuraDb = undefined; await pg.close(); });
afterEach(() => vi.unstubAllGlobals());

describe("rating a seller with the graph", () => {
  it("sends only the seller's name, country and one word per check, to the graph's id", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => responses(graphAnswer()));
    vi.stubGlobal("fetch", fetchMock);
    const out = await risk.assessSellerRisk(access, CHECKED);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toMatch(/\/v1\/responses$/);
    const body = JSON.parse(String(init.body)) as { model: string; instructions: string };
    expect(body.model).toBe("gr_test123");
    expect(JSON.parse(body.instructions)).toEqual({ seller: { name: "Ikeja Office Supply", country: "NG" }, checks: { sanctions: "no_match", registry: "not_found", email: "not_run" } });
    expect(String(init.body)).not.toContain("secret@ikeja.example");
    expect(String(init.body)).not.toContain("private note");
    expect(out).toMatchObject({ risk: "medium", raised: false, runId: "run-1" });
  });

  it("raises a rating the checks do not support, and records what the graph said", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => responses(graphAnswer({ risk: "low" }))));
    const out = await risk.assessSellerRisk(access, CHECKED);
    expect(out).toMatchObject({ risk: "medium", raised: true });

    await pg.exec("RESET ROLE");
    const logs = await pg.query<{ metadata: { graphRisk: string; risk: string; runId: string } }>(
      "SELECT metadata FROM audit_logs WHERE action = 'agent.seller_risk_assessed' ORDER BY created_at DESC LIMIT 1");
    await pg.exec("SET ROLE procura_app");
    expect(logs.rows[0]!.metadata).toMatchObject({ graphRisk: "low", risk: "medium", runId: "run-1" });
  });

  it("sends nothing when no check has been run, or for a marketplace seller", async () => {
    const fetchMock = vi.fn(async () => responses(graphAnswer()));
    vi.stubGlobal("fetch", fetchMock);
    await expect(risk.assessSellerRisk(access, BARE)).rejects.toMatchObject({ code: "NOTHING_CHECKED" });
    await expect(risk.assessSellerRisk(access, MARKET)).rejects.toMatchObject({ code: "SUPPLIER_NOT_VERIFIABLE" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives a plain error, and no rating, when the graph answers badly or the balance is gone", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => responses({ risk: "fine" })));
    await expect(risk.assessSellerRisk(access, CHECKED)).rejects.toMatchObject({ code: "SERV_BAD_OUTPUT" });
    vi.stubGlobal("fetch", vi.fn(async () => reply({ error: { message: "no credit" } }, 402)));
    await expect(risk.assessSellerRisk(access, CHECKED)).rejects.toMatchObject({ code: "SERV_BALANCE" });
  });
});

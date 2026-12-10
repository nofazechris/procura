"use client";

import { CHECK_RESULTS, anyCheckRun } from "@procura/procurement/core";
import { Icon } from "@/components/icon";
import { Pill } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { errorMessage, useAssessRisk, useRiskPlan } from "@/lib/queries";

const LABEL = { sanctions: "Sanctions", registry: "Registry", email: "Email" } as const;
const WORD: Record<string, string> = {
  no_match: "No match", possible_match: "Possible match", registered_active: "Registered", not_found: "Not found", inactive: "Inactive",
  unclear: "Unclear", deliverable: "Deliverable", undeliverable: "Undeliverable", disposable: "Throwaway", unreadable: "Unreadable", not_run: "Not run",
};
const GOOD = new Set(["no_match", "registered_active", "deliverable"]);
const BAD = new Set(["possible_match", "inactive", "undeliverable", "disposable"]);
const LEVEL = { low: { tone: "ok", word: "Low risk" }, medium: { tone: "warn", word: "Medium risk" }, high: { tone: "err", word: "High risk" } } as const;

/**
 * A SERV Graph reads the results of the paid checks and says how risky the seller looks. It is advice
 * for the person approving: it cannot approve, pay or change a limit.
 */
export function RiskPanel({ supplierId }: { supplierId: string }) {
  const { mode } = useApp();
  const plan = useRiskPlan(supplierId);
  const assess = useAssessRisk(supplierId);

  if (mode === "demo") return null;
  const d = plan.data;
  const r = assess.data;
  const ready = !!d && d.configured && anyCheckRun(d.checks);

  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="sec-head"><h2>Seller risk</h2></div>
      {plan.isLoading ? <p className="mut3" style={{ fontSize: 13 }}>Reading the checks…</p>
        : plan.isError ? <p className="mut" style={{ fontSize: 13 }}>{errorMessage(plan.error)}</p>
        : d ? (
          <>
            <p className="mut" style={{ fontSize: 12.5, marginBottom: 12 }}>
              A SERV Graph reads the results of the checks bought through Kite and explains the risk. It advises you. It cannot approve or pay.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {(Object.keys(CHECK_RESULTS) as (keyof typeof CHECK_RESULTS)[]).map((id) => (
                <Pill key={id} tone={GOOD.has(d.checks[id]) ? "ok" : BAD.has(d.checks[id]) ? "err" : "mute"}>{LABEL[id]}: {WORD[d.checks[id]]}</Pill>
              ))}
            </div>
            <button className="btn btn-sec" style={{ width: "100%", justifyContent: "center" }} disabled={!ready || assess.isPending} onClick={() => assess.mutate()}>
              <Icon name="shield" /> {assess.isPending ? "Running the graph…" : r ? "Rate again" : "Rate this seller"}
            </button>
            {!d.configured ? <p className="mut3" style={{ fontSize: 12, marginTop: 8 }}>The seller risk graph is not connected on this server.</p>
              : !anyCheckRun(d.checks) ? <p className="mut3" style={{ fontSize: 12, marginTop: 8 }}>Run at least one check on this seller first.</p> : null}
            {assess.isError ? <p className="ferr" style={{ fontSize: 12.5, marginTop: 8 }}>{errorMessage(assess.error)}</p> : null}
            {r ? (
              <div style={{ marginTop: 14 }} aria-live="polite">
                <Pill tone={LEVEL[r.risk].tone}>{LEVEL[r.risk].word}</Pill>
                <p style={{ margin: "8px 0", fontSize: 13.5, fontWeight: 600 }}>{r.headline}</p>
                {r.reasons.length ? <ul className="mut" style={{ margin: "0 0 8px", paddingLeft: 18, fontSize: 12.5 }}>{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul> : null}
                {r.nextSteps.length ? <><div className="eyebrow">Before you approve</div><ul className="mut" style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 12.5 }}>{r.nextSteps.map((x) => <li key={x}>{x}</li>)}</ul></> : null}
                {r.raised ? <p className="mut3" style={{ fontSize: 12, marginTop: 8 }}>The graph rated this lower than the checks allow, so Procura raised it.</p> : null}
              </div>
            ) : null}
          </>
        ) : null}
    </div>
  );
}

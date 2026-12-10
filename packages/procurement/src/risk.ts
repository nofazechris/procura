import type { VerificationStatus } from "@procura/shared";
import { VERIFY_CHECK_IDS, type VerifyCheckId } from "./verification";

/**
 * Seller risk: what the SERV Graph is told, and what Procura accepts back. Pure code with no network or
 * database access, so every rule here is unit tested.
 *
 * The rules that matter:
 *  - The graph sees only the outcome of each check, never free text from the seller or the services.
 *  - The graph may rate a seller as riskier than the checks show, never as safer.
 *  - An unknown check is unknown. Expired evidence counts as not run.
 *  - A line that says it is safe to pay, or tells the person what to decide, is removed.
 */

export const CHECK_RESULTS = {
  sanctions: ["no_match", "possible_match", "unreadable", "not_run"],
  registry: ["registered_active", "not_found", "inactive", "unclear", "unreadable", "not_run"],
  email: ["deliverable", "undeliverable", "disposable", "unreadable", "not_run"],
} as const;

export type CheckResults = { [K in VerifyCheckId]: (typeof CHECK_RESULTS)[K][number] };

export const RISK_LEVELS = ["low", "medium", "high"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export interface EvidenceForRisk {
  evidenceData: unknown;
  verificationStatus: VerificationStatus;
  expiresAt: Date | null;
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Reads the stored evidence of the paid checks into one fixed word per check. */
export function checkResults(rows: readonly EvidenceForRisk[], now: Date): CheckResults {
  const out: CheckResults = { sanctions: "not_run", registry: "not_run", email: "not_run" };
  for (const row of rows) {
    const data = rec(row.evidenceData);
    const check = VERIFY_CHECK_IDS.find((id) => id === data["check"]);
    if (!check || (row.expiresAt && row.expiresAt.getTime() <= now.getTime())) continue;
    const s = row.verificationStatus;
    if (check === "sanctions") {
      out.sanctions = s === "failed" ? "possible_match" : data["match_count"] === 0 ? "no_match" : "unreadable";
    } else if (check === "registry") {
      out.registry = s === "verified" ? "registered_active" : s === "failed" ? "inactive"
        : s === "unverified" ? (typeof data["legal_name"] === "string" ? "unclear" : "not_found") : "unreadable";
    } else {
      out.email = s === "verified" ? "deliverable" : s === "failed" ? "undeliverable" : data["disposable"] === true ? "disposable" : "unreadable";
    }
  }
  return out;
}

export const anyCheckRun = (r: CheckResults): boolean => VERIFY_CHECK_IDS.some((id) => r[id] !== "not_run");

const PROBLEMS: ReadonlySet<string> = new Set(["possible_match", "inactive", "undeliverable", "disposable"]);
const PASSES: ReadonlySet<string> = new Set(["no_match", "registered_active", "deliverable"]);

/** The least risk these results allow, by fixed rule. */
export function riskFloor(r: CheckResults): RiskLevel {
  const all = VERIFY_CHECK_IDS.map((id) => r[id] as string);
  if (all.some((x) => PROBLEMS.has(x))) return "high";
  return all.every((x) => PASSES.has(x)) ? "low" : "medium";
}

export interface GraphRisk { risk: RiskLevel; headline: string; reasons: string[]; next_steps: string[] }

export interface SellerRisk {
  risk: RiskLevel;
  headline: string;
  reasons: string[];
  nextSteps: string[];
  /** True when the graph rated the seller safer than the checks allow, so the rule overrode it. */
  raised: boolean;
  /** How many lines were removed for promising safety or deciding for the person. */
  removed: number;
}

const OVERREACH = /\b(safe to (pay|buy|order|proceed|approve)|(you (can|should|may)|go ahead and) (approve|pay|reject|buy|order|proceed)|(approve|reject) (the|this) order|guaranteed|(definitely|completely) (safe|legitimate|genuine)|fully verified)\b/i;
/** Only used while something is still unknown: no line may then call the seller verified or safe. */
const FALSE_COMFORT = /\b(seller|business|company|supplier|vendor) (is|has been) (verified|safe|legitimate|genuine|trustworthy)\b/i;
const NEGATION = /\b(not|no|nothing|never|cannot|can't|doesn't|isn't|whether|if)\b/i;
/** "The business is verified" is false comfort; "nothing shows the business is verified" is not. */
const falseComfort = (line: string) => { const m = FALSE_COMFORT.exec(line); return m !== null && !NEGATION.test(line.slice(0, m.index)); };

const HEADLINE: Record<RiskLevel, string> = {
  low: "All three checks came back clean. That lowers the risk; it does not prove the seller is honest.",
  medium: "Some of this seller could not be confirmed.",
  high: "At least one check found a problem. Review it before you approve anything.",
};

/** Applies the rules to what the graph answered. Nothing the model says can lower the floor. */
export function judgeRisk(answer: GraphRisk, results: CheckResults): SellerRisk {
  const floor = riskFloor(results);
  const rank = (l: RiskLevel) => RISK_LEVELS.indexOf(l);
  const raised = rank(answer.risk) < rank(floor);
  const risk = raised ? floor : answer.risk;
  const unknown = floor !== "low";
  let removed = 0;
  const clean = (line: string) => line.replace(/\s+/g, " ").trim().slice(0, 240);
  const ok = (line: string) => {
    if (!line) return false;
    if (OVERREACH.test(line) || (unknown && falseComfort(line))) { removed++; return false; }
    return true;
  };
  const headline = clean(answer.headline);
  const keepHeadline = !raised && ok(headline);
  return {
    risk,
    headline: keepHeadline ? headline : HEADLINE[risk],
    // A graph that rated the seller too safe wrote its reasons for the wrong rating, so they are dropped.
    reasons: raised ? [] : answer.reasons.map(clean).filter(ok).slice(0, 4),
    nextSteps: answer.next_steps.map(clean).filter(ok).slice(0, 3),
    raised,
    removed,
  };
}

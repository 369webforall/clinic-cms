import {
  TRIAGE_RULES,
  DRUG_ALLERGY_MAP,
  DRUG_DRUG_INTERACTIONS,
  CODING_RULES,
  FOLLOWUP_DEFAULTS,
  type TriageLevel,
} from "./knowledge";

export type TriageResult = {
  level: TriageLevel;
  score: number;
  reasons: string[];
  recommendations: string[];
};

export type CdsAlert = {
  type: "ALLERGY" | "INTERACTION" | "HISTORY";
  severity: "HIGH" | "MODERATE" | "LOW";
  message: string;
};

export type CdsResult = {
  alerts: CdsAlert[];
  safe: boolean;
  summary: string;
};

export type CodingSuggestion = {
  icd10: { code: string; label: string; confidence: number }[];
  cpt: { code: string; label: string; confidence: number }[];
  notes: string;
};

export type FollowUpSuggestion = {
  suggestedDate: string;
  daysFromNow: number;
  reason: string;
  pendingLabs: { id: string; testName: string; status: string }[];
  actions: string[];
};

export function runTriageAgent(input: {
  chiefComplaint?: string | null;
  notes?: string | null;
  reason?: string | null;
}): TriageResult {
  const text = [input.chiefComplaint, input.notes, input.reason]
    .filter(Boolean)
    .join(" \n ");
  const reasons: string[] = [];
  const order: TriageLevel[] = ["EMERGENCY", "URGENT", "SEMI_URGENT", "ROUTINE"];
  let best: TriageLevel = "ROUTINE";
  let bestIdx = 3;

  for (const rule of TRIAGE_RULES) {
    for (const p of rule.patterns) {
      if (p.test(text)) {
        reasons.push(rule.reason);
        const idx = order.indexOf(rule.level);
        if (idx < bestIdx) {
          bestIdx = idx;
          best = rule.level;
        }
        break;
      }
    }
  }

  const uniqueReasons = [...new Set(reasons)];
  const recommendations: string[] = [];
  if (best === "EMERGENCY") {
    recommendations.push("Escalate immediately — notify doctor / consider ER");
    recommendations.push("Do not place at end of routine queue");
  } else if (best === "URGENT") {
    recommendations.push("Prioritize next available clinical slot");
    recommendations.push("Document NVS on arrival");
  } else if (best === "SEMI_URGENT") {
    recommendations.push("Same-day assessment preferred");
  } else {
    recommendations.push("Suitable for scheduled routine appointment");
  }
  if (!text.trim()) {
    recommendations.push("Insufficient symptom text — ask for chief complaint");
  }

  const score =
    best === "EMERGENCY" ? 95 : best === "URGENT" ? 75 : best === "SEMI_URGENT" ? 50 : 20;

  return {
    level: best,
    score,
    reasons: uniqueReasons.length ? uniqueReasons : ["No high-risk patterns matched"],
    recommendations,
  };
}

export function runCdsAgent(input: {
  allergies?: string[];
  chronicConditions?: string[];
  medications?: string[];
  clinicalNotes?: string;
}): CdsResult {
  const alerts: CdsAlert[] = [];
  const meds = (input.medications ?? []).filter(Boolean);
  const allergies = (input.allergies ?? []).filter(Boolean);
  const notes = input.clinicalNotes || "";
  const chronic = (input.chronicConditions ?? []).join(" ");

  for (const allergy of allergies) {
    for (const rule of DRUG_ALLERGY_MAP) {
      if (!rule.allergen.test(allergy)) continue;
      for (const med of meds) {
        if (rule.drugs.test(med)) {
          alerts.push({
            type: "ALLERGY",
            severity: "HIGH",
            message: `${rule.message}: "${allergy}" vs "${med}"`,
          });
        }
      }
    }
  }

  for (let i = 0; i < meds.length; i++) {
    for (let j = i + 1; j < meds.length; j++) {
      const m1 = meds[i];
      const m2 = meds[j];
      for (const inter of DRUG_DRUG_INTERACTIONS) {
        if (
          (inter.a.test(m1) && inter.b.test(m2)) ||
          (inter.a.test(m2) && inter.b.test(m1))
        ) {
          alerts.push({
            type: "INTERACTION",
            severity: inter.severity,
            message: `${inter.message}: ${m1} + ${m2}`,
          });
        }
      }
    }
  }

  if (/renal|ckd|kidney/i.test(chronic + notes)) {
    for (const med of meds) {
      if (/ibuprofen|nsaid|diclofenac|naproxen/i.test(med)) {
        alerts.push({
          type: "HISTORY",
          severity: "MODERATE",
          message: `Renal impairment history — caution with NSAID (${med})`,
        });
      }
    }
  }

  const high = alerts.filter((a) => a.severity === "HIGH").length;
  const safe = alerts.length === 0;
  return {
    alerts,
    safe,
    summary: safe
      ? "No allergy or interaction alerts from rule engine"
      : `${alerts.length} alert(s) — ${high} high severity. Review before prescribing.`,
  };
}

export function runCodingAgent(input: {
  chiefComplaint?: string | null;
  subjective?: string | null;
  objective?: string | null;
  assessment?: string | null;
  plan?: string | null;
  diagnoses?: string[];
  orthoSummary?: string;
}): CodingSuggestion {
  const text = [
    input.chiefComplaint,
    input.subjective,
    input.objective,
    input.assessment,
    input.plan,
    input.diagnoses?.join(" "),
    input.orthoSummary,
  ]
    .filter(Boolean)
    .join(" \n ");

  const icdMap = new Map<string, { code: string; label: string; confidence: number }>();
  const cptMap = new Map<string, { code: string; label: string; confidence: number }>();

  for (const rule of CODING_RULES) {
    let hits = 0;
    for (const p of rule.patterns) {
      if (p.test(text)) hits++;
    }
    if (hits === 0) continue;
    const confidence = Math.min(0.95, 0.55 + hits * 0.15);
    for (const c of rule.icd10) {
      const prev = icdMap.get(c.code);
      if (!prev || prev.confidence < confidence) {
        icdMap.set(c.code, { ...c, confidence });
      }
    }
    for (const c of rule.cpt) {
      const prev = cptMap.get(c.code);
      if (!prev || prev.confidence < confidence) {
        cptMap.set(c.code, { ...c, confidence });
      }
    }
  }

  for (const d of input.diagnoses ?? []) {
    const codeMatch = d.match(/([A-Z]\d{2}(?:\.\d+)?)/);
    if (codeMatch && !icdMap.has(codeMatch[1])) {
      icdMap.set(codeMatch[1], {
        code: codeMatch[1],
        label: d.replace(codeMatch[1], "").replace(/^[\s\-–—:]+/, "").trim() || "From documentation",
        confidence: 0.9,
      });
    }
  }

  const icd10 = [...icdMap.values()].sort((a, b) => b.confidence - a.confidence).slice(0, 8);
  const cpt = [...cptMap.values()].sort((a, b) => b.confidence - a.confidence).slice(0, 6);

  return {
    icd10,
    cpt,
    notes: icd10.length
      ? "Suggestions are decision-support only — verify before claim submission."
      : "No coding rules matched. Add more clinical detail.",
  };
}

export function runFollowUpAgent(input: {
  assessment?: string | null;
  plan?: string | null;
  diagnoses?: string[];
  completedAt?: Date | string | null;
  pendingLabs?: { id: string; testName: string; status: string }[];
}): FollowUpSuggestion {
  const text = [input.assessment, input.plan, input.diagnoses?.join(" ")]
    .filter(Boolean)
    .join(" ");
  let days = 14;
  let reason = "Routine clinical follow-up";

  for (const rule of FOLLOWUP_DEFAULTS) {
    if (rule.patterns.some((p) => p.test(text))) {
      days = rule.days;
      reason = rule.reason;
      break;
    }
  }

  const base = input.completedAt ? new Date(input.completedAt) : new Date();
  const suggested = new Date(base);
  suggested.setDate(suggested.getDate() + days);

  const pendingLabs = (input.pendingLabs ?? []).filter(
    (l) => !["COMPLETED", "CANCELLED"].includes(l.status)
  );

  const actions = [`Schedule follow-up in ~${days} days (${reason})`];
  if (pendingLabs.length) {
    actions.push(`Track ${pendingLabs.length} pending lab result(s)`);
  }
  actions.push("Send appointment reminder 24h before (stub)");

  return {
    suggestedDate: suggested.toISOString().slice(0, 10),
    daysFromNow: days,
    reason,
    pendingLabs,
    actions,
  };
}

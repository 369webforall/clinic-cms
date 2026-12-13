/** Rule-based clinical knowledge for Clinic CMS agents (no external API). */

export type TriageLevel = "EMERGENCY" | "URGENT" | "SEMI_URGENT" | "ROUTINE";

export const TRIAGE_RULES: {
  level: TriageLevel;
  patterns: RegExp[];
  reason: string;
}[] = [
  {
    level: "EMERGENCY",
    patterns: [
      /open\s+fracture|compound\s+fracture/i,
      /neurovascular\s+(compromise|deficit|injury)/i,
      /compartment\s+syndrome/i,
      /cauda\s+equina/i,
      /unable\s+to\s+(feel|move)|paralysis/i,
      /active\s+bleeding|hemorrhage/i,
      /chest\s+pain|shortness\s+of\s+breath/i,
      /septic\s+arthritis|fever.{0,20}joint/i,
    ],
    reason: "Possible limb- or life-threatening presentation",
  },
  {
    level: "URGENT",
    patterns: [
      /dislocat/i,
      /fracture|broken\s+bone|foosh/i,
      /unable\s+to\s+bear\s+weight|non[\s-]?weight/i,
      /numbness|tingling|paresthesia/i,
      /high[\s-]?energy|motor\s+vehicle|fall\s+from\s+height/i,
    ],
    reason: "Acute injury needing prompt orthopedic assessment",
  },
  {
    level: "SEMI_URGENT",
    patterns: [
      /sprain|strain|twist/i,
      /swelling|effusion/i,
      /worsening\s+pain|severe\s+pain/i,
      /post[\s-]?op|postoperative/i,
      /infection|wound|discharge|redness/i,
    ],
    reason: "Significant symptoms; same-day assessment preferred",
  },
  {
    level: "ROUTINE",
    patterns: [
      /chronic|osteoarthritis|oa\b|follow[\s-]?up|review|stiffness/i,
      /physiotherapy|physio|mild\s+pain/i,
    ],
    reason: "Chronic or stable complaint suitable for routine slot",
  },
];

export const DRUG_ALLERGY_MAP: {
  allergen: RegExp;
  drugs: RegExp;
  message: string;
}[] = [
  {
    allergen: /penicillin|amoxicillin|ampicillin|beta[\s-]?lactam/i,
    drugs: /amoxicillin|ampicillin|penicillin|augmentin|clavulanate|cephalexin/i,
    message: "Possible beta-lactam cross-reactivity",
  },
  {
    allergen: /nsaid|ibuprofen|aspirin|diclofenac|naproxen|aceclofenac/i,
    drugs: /ibuprofen|diclofenac|naproxen|aceclofenac|aspirin|ketorolac|nimesulide/i,
    message: "NSAID allergy / intolerance — avoid this class",
  },
  {
    allergen: /sulfa|sulfonamide|cotrimoxazole/i,
    drugs: /sulfamethoxazole|cotrimoxazole|trimethoprim|sulfasalazine/i,
    message: "Sulfa allergy — avoid sulfonamide antibiotics",
  },
];

export const DRUG_DRUG_INTERACTIONS: {
  a: RegExp;
  b: RegExp;
  severity: "HIGH" | "MODERATE";
  message: string;
}[] = [
  {
    a: /warfarin|acenocoumarol/i,
    b: /ibuprofen|diclofenac|naproxen|aspirin|nsaid/i,
    severity: "HIGH",
    message: "NSAID + anticoagulant increases bleeding risk",
  },
  {
    a: /methotrexate/i,
    b: /ibuprofen|nsaid|diclofenac/i,
    severity: "HIGH",
    message: "NSAIDs may increase methotrexate toxicity",
  },
  {
    a: /enalapril|ramipril|lisinopril|telmisartan|losartan|ace\s*inhibitor|arb\b/i,
    b: /ibuprofen|nsaid|diclofenac|naproxen/i,
    severity: "MODERATE",
    message: "NSAID + ACEI/ARB may worsen renal function",
  },
  {
    a: /prednisolone|prednisone|dexamethasone|steroid/i,
    b: /ibuprofen|nsaid|diclofenac/i,
    severity: "MODERATE",
    message: "NSAID + systemic steroid increases GI bleed risk",
  },
];

export const CODING_RULES: {
  patterns: RegExp[];
  icd10: { code: string; label: string }[];
  cpt: { code: string; label: string }[];
}[] = [
  {
    patterns: [/distal\s+radius|colles|foosh|wrist\s+fracture/i],
    icd10: [{ code: "S52.5", label: "Fracture of lower end of radius" }],
    cpt: [
      { code: "25600", label: "Closed treatment of distal radial fracture" },
      { code: "29075", label: "Application of short arm cast" },
    ],
  },
  {
    patterns: [/scaphoid/i],
    icd10: [{ code: "S62.0", label: "Fracture of scaphoid bone of wrist" }],
    cpt: [{ code: "25622", label: "Closed treatment of scaphoid fracture" }],
  },
  {
    patterns: [/ankle\s+sprain|atfl|lateral\s+ligament/i],
    icd10: [{ code: "S93.4", label: "Sprain of ankle" }],
    cpt: [{ code: "29515", label: "Application of short leg splint" }],
  },
  {
    patterns: [/oa\b|osteoarthritis|kellgren|knee\s+pain/i],
    icd10: [
      { code: "M17.11", label: "Primary osteoarthritis, right knee" },
      { code: "M17.12", label: "Primary osteoarthritis, left knee" },
    ],
    cpt: [
      { code: "20610", label: "Arthrocentesis / injection major joint" },
      { code: "99213", label: "Office visit established patient" },
    ],
  },
  {
    patterns: [/shoulder\s+dislocat|glenohumeral/i],
    icd10: [{ code: "S43.0", label: "Dislocation of shoulder joint" }],
    cpt: [{ code: "23650", label: "Closed treatment of shoulder dislocation" }],
  },
  {
    patterns: [/rotator\s+cuff/i],
    icd10: [{ code: "M75.1", label: "Rotator cuff tear or rupture" }],
    cpt: [{ code: "99213", label: "Office visit established patient" }],
  },
  {
    patterns: [/lumbar|low\s+back|lumbago|sciatica/i],
    icd10: [
      { code: "M54.5", label: "Low back pain" },
      { code: "M54.4", label: "Lumbago with sciatica" },
    ],
    cpt: [{ code: "99213", label: "Office visit established patient" }],
  },
  {
    patterns: [/vitamin\s+d|vit\.?\s*d/i],
    icd10: [{ code: "E55.9", label: "Vitamin D deficiency, unspecified" }],
    cpt: [{ code: "82306", label: "Vitamin D; 25 hydroxy" }],
  },
];

export const FOLLOWUP_DEFAULTS: {
  patterns: RegExp[];
  days: number;
  reason: string;
}[] = [
  { patterns: [/fracture|cast|reduction/i], days: 14, reason: "Fracture clinic / cast review" },
  { patterns: [/sprain|brace|rice/i], days: 7, reason: "Soft-tissue injury review" },
  { patterns: [/injection|hyaluronic|steroid\s+inject/i], days: 28, reason: "Post-injection check" },
  { patterns: [/oa|osteoarthritis|chronic/i], days: 90, reason: "Chronic disease follow-up" },
  { patterns: [/post[\s-]?op|surgery/i], days: 10, reason: "Post-operative review" },
  { patterns: [/wound|infection/i], days: 3, reason: "Wound check" },
];

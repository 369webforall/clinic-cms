export type AuditJsonValue =
  | string
  | number
  | boolean
  | null
  | AuditJsonValue[]
  | { [key: string]: AuditJsonValue };

function toAuditJson(value: unknown): AuditJsonValue {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toAuditJson);
  if (typeof value === "object") {
    const snapshot: { [key: string]: AuditJsonValue } = {};
    for (const [key, nestedValue] of Object.entries(value)) {
      snapshot[key] = toAuditJson(nestedValue);
    }
    return snapshot;
  }
  throw new TypeError("Unsupported value in audit snapshot");
}

export function auditChange(before: unknown, after: unknown) {
  return {
    before: toAuditJson(before),
    after: toAuditJson(after),
  };
}

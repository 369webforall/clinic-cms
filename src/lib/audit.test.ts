import assert from "node:assert/strict";
import test from "node:test";
import { auditChange } from "./audit";

test("audit changes preserve previous and next values as JSON-safe snapshots", () => {
  const changedAt = new Date("2026-12-13T00:00:00.000Z");
  assert.deepEqual(
    auditChange(
      { status: "OPEN", diagnoses: ["A"], completedAt: null },
      { status: "COMPLETED", diagnoses: ["A", "B"], completedAt: changedAt }
    ),
    {
      before: { status: "OPEN", diagnoses: ["A"], completedAt: null },
      after: {
        status: "COMPLETED",
        diagnoses: ["A", "B"],
        completedAt: "2026-12-13T00:00:00.000Z",
      },
    }
  );
});

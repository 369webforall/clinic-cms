import assert from "node:assert/strict";
import test from "node:test";
import { isAccountSessionValid } from "./auth-session";

test("account sessions are invalidated by deactivation or account updates", () => {
  const updatedAt = new Date("2026-12-13T02:00:00.000Z");
  assert.equal(
    isAccountSessionValid(
      { isActive: true, updatedAt },
      updatedAt.toISOString()
    ),
    true
  );
  assert.equal(
    isAccountSessionValid(
      { isActive: false, updatedAt },
      updatedAt.toISOString()
    ),
    false
  );
  assert.equal(
    isAccountSessionValid(
      { isActive: true, updatedAt: new Date("2026-12-13T02:01:00.000Z") },
      updatedAt.toISOString()
    ),
    false
  );
  assert.equal(isAccountSessionValid(null, updatedAt.toISOString()), false);
});

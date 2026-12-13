import assert from "node:assert/strict";
import test from "node:test";
import { lockOnlineScheduling, schedulingDisabledResponse } from "./online-scheduling.ts";

test("online scheduling checks the persisted setting and fails closed if missing", async () => {
  for (const enabled of [true, false]) {
    const tx = { $queryRaw: async () => [{ enabled }] };
    assert.equal(await lockOnlineScheduling(tx), enabled);
  }
  await assert.rejects(
    lockOnlineScheduling({ $queryRaw: async () => [] }),
    /setting is missing/
  );
});

test("disabled scheduling returns a non-cacheable, identifiable unavailable response", async () => {
  const response = schedulingDisabledResponse();
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const payload = await response.json();
  assert.equal(payload.code, "ONLINE_SCHEDULING_DISABLED");
  assert.match(payload.error, /back soon/i);
});

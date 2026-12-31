import assert from "node:assert/strict";
import test from "node:test";
import { mayClaim, streamCursor } from "../packages/domain/src";

test("only the verified, current invitee may claim or resume", () => {
  const member = { email: "sara@example.com", userId: null, revokedAt: null };
  const user = { emailVerified: true, email: "Sara@example.com", id: "sara" };
  assert.ok(mayClaim(member, user));
  assert.ok(mayClaim({ ...member, userId: user.id }, user));
  assert.ok(!mayClaim({ ...member, userId: "previous" }, user));
  assert.ok(!mayClaim({ ...member, revokedAt: new Date() }, user));
  assert.ok(!mayClaim(member, { ...user, emailVerified: false }));
  assert.ok(!mayClaim(member, { ...user, email: "other@example.com" }));
});
test("reconnection takes precedence over original stream cursor", () => {
  assert.equal(streamCursor("3", "1"), 3);
  assert.equal(streamCursor(undefined, "1"), 1);
  assert.equal(streamCursor("-1", "1"), null);
});

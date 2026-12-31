import assert from "node:assert/strict";
import test from "node:test";
import { socialProviders } from "../apps/api/src/providers";

test("hide unconfigured providers and refuse partial credentials or insecure Apple callbacks", () => {
  const origin = "http://127.0.0.1:4810";
  assert.deepEqual(socialProviders(origin, {}), {});
  assert.throws(() => socialProviders(origin, { GOOGLE_CLIENT_ID: "id" }));
  assert.throws(() =>
    socialProviders(origin, { APPLE_CLIENT_ID: "id", APPLE_CLIENT_SECRET: "secret" }),
  );
});

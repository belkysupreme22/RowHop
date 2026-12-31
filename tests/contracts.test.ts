import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import SwaggerParser from "@apidevtools/swagger-parser";
import Ajv from "ajv";
import addFormats from "ajv-formats";

test("M0 requests, responses and stream deltas match the published contract", async () => {
  const spec = await SwaggerParser.validate("docs/m0/openapi.yaml");
  if (!("components" in spec)) throw Error("Expected OpenAPI 3");
  const ajv = addFormats(new Ajv({ strict: false }));
  const examples = JSON.parse(readFileSync("docs/m0/examples.json", "utf8"));
  for (const { schema, body, expectedValid } of examples) {
    const shape: object | boolean | undefined = spec.components?.schemas?.[schema];
    assert.ok(shape);
    assert.equal(ajv.validate(shape, body), expectedValid, schema);
  }
});

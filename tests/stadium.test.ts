import assert from "node:assert/strict";
import test from "node:test";
import { blocks, position, stadiumSeats } from "../packages/domain/src/stadium";

test("all stadium seats have stable labels, prices and camera positions", () => {
  const seats = stadiumSeats();
  assert.equal(blocks.length, 40);
  assert.equal(seats.length, 29280);
  assert.equal(new Set(seats.map((s) => s.id)).size, 29280);
  assert.equal(new Set(seats.map((s) => s.label)).size, 29280);
  for (const i of [17, 18, 19]) {
    const seat = position(12, 1, 8, i);
    assert.equal(seat.id, `213-9-${i + 1}`);
    const record = seats.find((s) => s.label === seat.id);
    assert.equal(record?.price, 80000);
    assert.equal(record.status, "available");
    assert.equal(seat.z, 63.72);
  }
});

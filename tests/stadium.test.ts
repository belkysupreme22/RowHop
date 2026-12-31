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

import { options } from "../packages/domain/src/blocks";

test("a group is recommended in one stadium row at its section price", () => {
  const seats = stadiumSeats()
    .filter((s) => s.label.startsWith("213-"))
    .map((s) => ({ ...s, priceMinor: s.price }));
  const central = options(seats, 3)[0];
  assert.equal(central.totalMinor, 240000);
  assert.deepEqual(
    central.seatIds.map((id) => seats.find((s) => s.id === id)?.label),
    ["213-9-18", "213-9-19", "213-9-20"],
  );
  assert.deepEqual(
    options(
      seats.slice(32, 35).map((s) => ({ ...s, status: "available" })),
      3,
    ),
    [],
  );
});

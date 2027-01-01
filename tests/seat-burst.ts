import assert from "node:assert/strict";

export function report(label: string, samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (q: number) => Math.round(sorted[Math.ceil(q * sorted.length) - 1]);
  console.log(
    JSON.stringify({
      label,
      n: sorted.length,
      p50: at(0.5),
      p95: at(0.95),
      max: at(1),
      unit: "ms",
      samples: samples.map(Math.round),
    }),
  );
  return at(0.95);
}

// Read through the edge and refetch the same section a browser would show.
export async function observe(
  base: string,
  show: string,
  inventory: () => Promise<{ revision: number; seats: { status: string }[] }>,
) {
  const response = await fetch(`${base}/performances/${show}/stream?after=0`, {
    headers: { "Accept-Encoding": "identity" },
    signal: AbortSignal.timeout(12000),
  });
  assert.equal(response.status, 200);
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  assert.ok(reader);
  try {
    let frame = "";
    while (!frame.includes("\n\n")) {
      const chunk = await reader.read();
      assert.ok(!chunk.done, "Disconnected before inventory changed");
      frame += chunk.value;
    }
    const event = JSON.parse(
      frame
        .split("\n")
        .find((line) => line.startsWith("data: "))
        ?.slice(6) ?? "null",
    );
    assert.equal(event.resourceId, show);
    assert.equal(Number(event.revision), 1);
    const fresh = await inventory();
    assert.equal(Number(fresh.revision), 1);
    assert.equal(fresh.seats.filter((s) => s.status === "held").length, 3);
    return performance.now();
  } finally {
    await reader.cancel();
  }
}

import { generate } from "otplib";
import type { Page } from "playwright-core";
import { provision } from "../apps/api/src/venue/provision";
import { pool } from "../packages/db/src";

export async function venueFlow(
  staff: Page,
  host: Page,
  viewer: Page,
  show: string,
  title: string,
  order: string,
  approve: boolean,
) {
  const actor = await provision();
  try {
    await pool.query(
      "insert into operator_grant(user_id,venue_id) select $1,l.venue from performance p join cinema_layout l on l.id=p.layout_id where p.id=$2",
      [actor.id, show],
    );
    await pool.query("insert into gate_grant(user_id,performance_id,gate) values($1,$2,'North')", [
      actor.id,
      show,
    ]);
    const card = viewer.locator(".wallet-ticket").filter({ hasText: title }).first();
    const response = viewer.waitForResponse((r) => r.url().endsWith("/credential"));
    await card.getByText("Show QR").click();
    const { credential } = await (await response).json();
    const image = await card.locator(".pass-code svg").screenshot();
    const details = await host.context().newPage();
    await details.goto(`/orders?id=${order}`);
    await details.getByText("Request cancellation", { exact: true }).click();
    await details.getByLabel("Reason").fill("Change of plans");
    await details.getByText("Suspend passes and request review").click();
    await card.getByText(/Suspended/).waitFor();
    await card.locator("svg").waitFor({ state: "detached" });
    await staff.goto("/ops");
    await staff.getByLabel("Staff email").fill(actor.email);
    await staff.getByLabel("Password").fill(actor.password);
    await staff.getByRole("button", { name: "Continue" }).click();
    await staff.getByLabel("Authenticator code").fill(await generate({ secret: actor.secret }));
    await staff.getByRole("button", { name: "Verify access" }).click();
    const item = staff.locator(".op-item").filter({ hasText: order.slice(0, 8).toUpperCase() });
    await item.getByText("Review request").click();
    await item.getByLabel("Decision reason").fill("Checked booking");
    await item.getByText(approve ? "Approve refund" : "Deny", { exact: true }).click();
    await card.getByText(approve ? /Revoked/ : /Ready to scan/).waitFor();
    if (approve) await details.getByText("Refund completed.").waitFor();
    await details.close();
    await staff.goto("/gate");
    // Feed the wallet pixels into the real decoder in place of a physical webcam.
    await staff.evaluate(
      async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 640;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw Error("No canvas");
        ctx.imageSmoothingEnabled = false;
        Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
          async value() {
            const stream = canvas.captureStream(10);
            setTimeout(() => ctx.drawImage(img, 0, 0, 640, 640), 100);
            return stream;
          },
        });
      },
      `data:image/png;base64,${image.toString("base64")}`,
    );
    await staff.getByText("Scan QR", { exact: true }).click();
    await staff.getByRole("heading", { name: approve ? "Pass revoked" : "Admit one" }).waitFor();
    if (!approve) {
      await card.getByText("Already admitted").waitFor();
      await staff.getByLabel("Gate code").fill(credential);
      await staff.getByText("Check pass").click();
      await staff.getByRole("heading", { name: "Already admitted" }).waitFor();
    }
    console.log(
      title,
      approve
        ? "wallet QR revoked and refund confirmed"
        : "restored QR admitted once, duplicate refused",
    );
  } finally {
    await staff.context().close();
    await pool.query("delete from operator_grant where user_id=$1", [actor.id]);
    await pool.query("delete from gate_grant where user_id=$1", [actor.id]);
    await pool.query('delete from "staffUser" where id=$1', [actor.id]);
  }
}

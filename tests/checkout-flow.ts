import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium, type Page } from "playwright-core";
import { pool, transaction } from "../packages/db/src";
import { cleanup } from "./checkout-fixtures";
import { login, review } from "./journeys";
import { venueFlow } from "./venue-flow";

const reverse = process.argv.includes("--reverse");
const retain = process.argv.includes("--retain-drill");
if (retain) {
  assert.equal(process.env.ORIGIN, "http://127.0.0.1:4910");
  assert.equal(new URL(process.env.DATABASE_URL ?? "").host, "127.0.0.1:4912");
}
const baseURL = process.env.ORIGIN;
assert.equal(process.env.ROWHOP_ENV, "sandbox");
assert.ok(baseURL && new URL(baseURL).hostname === "127.0.0.1");
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--enable-unsafe-swiftshader"],
});
const shows: string[] = [],
  emails = [`${randomUUID()}@example.com`, `${randomUUID()}@example.com`];
const errors: string[] = [];
async function phone() {
  const context = await browser.newContext({
    baseURL,
    viewport: reverse ? { width: 360, height: 800 } : { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  const p = await context.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(30000);
  return p;
}
const host = await phone(),
  guest = await phone();
const tap = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).tap();
async function shot(name: string) {
  if (process.env.CAPTURE)
    await host.screenshot({ path: `${process.env.CAPTURE}/m5-${name}.png`, fullPage: true });
}
async function journey(stadium: boolean) {
  let link = "";
  const title = stadium ? "Addis Derby" : "Umbra";
  const id = randomUUID();
  shows.push(id);
  await transaction(async (db) => {
    const source = (
      await db.query(
        `select p.id from performance p join event e on e.id=p.event_id where e.title=$1 and sales_close>now() and exists(select 1 from performance_seat where performance_id=p.id) limit 1`,
        [title],
      )
    ).rows[0].id;
    await db.query(
      `insert into performance(id,event_id,layout_id,starts_at,sales_close) select $1,event_id,layout_id,now()+interval '1 hour',now()+interval '40 minutes' from performance where id=$2`,
      [id, source],
    );
    await db.query(
      `insert into performance_seat(performance_id,id,label,price,status,section_id) select $1,id,label,price,'available',section_id from performance_seat where performance_id=$2`,
      [id, source],
    );
  });
  // Narrow the real schedule to disposable inventory so no demo seats are sold.
  await host.route("**/events/*/performances", async (route) => {
    const response = await route.fetch();
    const rows = await response.json();
    await route.fulfill({ response, json: rows.filter((s: { id: string }) => s.id === id) });
  });
  await host.goto("/");
  await host.getByRole("button", { name: stadium ? /football/i : /cinema/i }).tap();
  await host.getByRole("heading", { name: title }).waitFor();
  await host.getByText("View event →").click();
  await tap(host, "Add ticket");
  await tap(host, stadium ? "Choose section & seats" : "See times & seats");
  await tap(host, "Preview seats");
  await host.frameLocator("iframe").locator("#world[data-loaded=true]").waitFor();
  await tap(host, "Compare");
  await host.frameLocator("iframe").locator("#pinned").waitFor();
  if (!stadium) {
    await tap(host, "Continue");
    await login(host, emails[0]);
  } else {
    await tap(host, "Plan with friends");
    await host.getByLabel("Friend 1 name").fill("Sara");
    await host.getByLabel("Friend 1 email").fill(emails[1]);
    await tap(host, "Create group");
    await tap(host, "Get group link");
    link = await host.getByLabel("Private group link").inputValue();
    await guest.goto(link);
    await login(guest, emails[1]);
    await tap(guest, "Accept invitation");
    await tap(guest, "I’m going");
    await host.getByText("2 going").waitFor();
    await tap(host, "Review seats");
  }
  await tap(host, "Hold seats");
  await tap(host, "Continue to checkout");
  await host.getByRole("heading", { name: "Checkout", exact: true }).waitFor();
  const amount = stadium ? "1,600" : "700";
  await shot(stadium ? "stadium" : "cinema");
  await review(host);
  const delayed = stadium !== reverse;
  if (!delayed) {
    await tap(host, "Decline");
    await tap(host, `Pay ETB ${amount}`);
    await host.getByRole("heading", { name: "Payment declined" }).waitFor();
    await shot("decline");
    await tap(host, `Retry ETB ${amount}`);
  } else {
    await tap(host, "Delay approval");
    await host.route(
      "**/orders/*/attempts",
      async (route) => {
        const accepted = await route.fetch();
        assert.equal(accepted.status(), 202);
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
    await tap(host, `Pay ETB ${amount}`);
    await host.getByText(/Connection interrupted/).waitFor();
    await host.reload();
    await host.getByRole("heading", { name: "Checking payment" }).waitFor();
    assert.equal(await host.getByRole("button", { name: /Pay ETB/ }).count(), 0);
    await shot("pending");
    await host.goto("/tickets");
    await host.getByText(new RegExp(`${title} .*Checking payment`)).click();
  }
  await host.getByRole("heading", { name: "Booking confirmed" }).waitFor();
  await shot("confirmed");
  const orderId = new URL(host.url()).searchParams.get("id");
  const count = await pool.query("select state from payment_attempt where order_id=$1", [orderId]);
  assert.equal(count.rowCount, delayed ? 1 : 2);
  assert.equal(count.rows.filter((r) => r.state === "verified").length, 1);
  assert.equal(
    (
      await pool.query(
        "select id from performance_seat where performance_id=$1 and status='sold'",
        [id],
      )
    ).rowCount,
    2,
  );
  await host.getByText("View my tickets").click();
  const cards = host.locator(".wallet-ticket").filter({ hasText: title });
  await cards.first().waitFor();
  assert.equal(await cards.count(), stadium ? 1 : 2);
  if (stadium) {
    await guest.getByText(/Booking confirmed/).waitFor();
    await guest.goto("/tickets");
    await guest.locator(".wallet-ticket").waitFor();
    assert.equal(await guest.locator(".wallet-ticket").count(), 1);
  }
  await host.unroute("**/events/*/performances");
  assert.ok(orderId);
  await venueFlow(await phone(), host, stadium ? guest : host, id, title, orderId, delayed);
  if (stadium) {
    await guest.goto(link);
    await tap(guest, "Accept invitation");
    await guest.getByText(delayed ? /This plan has been cancelled/ : /Booking confirmed/).waitFor();
  }
  console.log(title, "verified from discovery through checkout and wallet");
}
try {
  await journey(false);
  await journey(true);
  assert.deepEqual(errors, []);
} catch (e) {
  await shot("last");
  console.error(new URL(host.url()).pathname, errors);
  throw e;
} finally {
  await browser.close();
  const users = (await pool.query('select id from "user" where email=any($1)', [emails])).rows.map(
    (r) => r.id,
  );
  if (!retain) await cleanup(shows, users);
  await pool.end();
}

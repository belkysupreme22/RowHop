import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium, type Page } from "playwright-core";

const origin = process.env.ORIGIN ?? "http://127.0.0.1:4810";
const mailbox = process.env.MAIL_URL ?? "http://127.0.0.1:4811";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
console.log("Launched browser");
const errors: string[] = [];
async function device(width: number) {
  const context = await browser.newContext({ baseURL: origin, viewport: { width, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("response", (r) => {
    if (r.url().includes("/api/")) console.log(r.status(), new URL(r.url()).pathname);
  });
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(err.message.slice(0, 130));
  });
  return page;
}
async function login(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  const send = async () => {
    const response = page.waitForResponse((r) => r.url().endsWith("/send-verification-otp"));
    await page.getByText("Send code").click();
    return response;
  };
  let sent = await send();
  if (sent.status() === 429) {
    const seconds = Number(sent.headers()["x-retry-after"] ?? 60);
    assert.ok(seconds >= 0 && seconds <= 60);
    await wait((seconds + 1) * 1000);
    sent = await send();
  }
  assert.equal(sent.status(), 200);
  await page.getByLabel("Verification code").waitFor();
  console.log("Read inbox");
  const messages = await (await fetch(`${mailbox}/api/v1/messages`)).json();
  const first = messages.messages.find(
    (m: { To: { Address: string }[] }) => m.To[0].Address === email,
  );
  assert.ok(first);
  const mail = await (await fetch(`${mailbox}/api/v1/message/${first.ID}`)).json();
  await page.getByLabel("Verification code").fill(mail.Text.match(/\d{6}/)[0]);
  await page.getByText("Verify code").click();
}
async function review(page: Page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log("Review layout");
  const result = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    result.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => v.id),
    [],
  );
}
try {
  const page = await device(390);
  await page.goto("/");
  await review(page);
  await page.getByRole("button", { name: /football/i }).click();
  await page.getByText("View event →").click();
  await page.getByText("Addis Arena · South stand").waitFor();
  await page.reload();
  await page.getByText("Addis Arena · South stand").waitFor();
  await page.goBack();
  await page.getByRole("button", { name: /cinema/i }).click();
  await page.getByText("View event →").click();
  await page.getByText("Screen One · 2D · English").waitFor();
  await page.getByLabel("Add ticket").click();
  await page.getByLabel(/Seat preference/).click();
  await page.getByRole("button", { name: "Aisle", exact: true }).click();
  await page.getByText("Save draft →").click();
  await page.getByText("Sign in to continue").click();
  await login(page, "organiser@example.com");
  await page.getByText("Resume Umbra · 2 tickets").waitFor();
  await page.reload();
  await page.getByText("Resume Umbra · 2 tickets").click();
  await page.getByText("2", { exact: true }).waitFor();
  await page.getByLabel("Seat preference · Aisle").waitFor();
  console.log("Both events, history, email OTP and draft recovery passed");
  const invite = process.env.INVITE_TOKEN;
  assert.ok(invite);
  await page.goto(`/join#${invite}`);
  await page.getByText("Accept invitation").click();
  await page.getByText("Sign in with the invited email.").waitFor();
  const friend = await device(1280);
  await friend.goto(`/join#${invite}`);
  await login(friend, "sara@example.com");
  await friend.getByText("Accept invitation").click();
  await friend.getByText("Invitation accepted.").waitFor();
  assert.equal(new URL(friend.url()).hash, "");
  const key = crypto.randomUUID();
  const retry = (token: string) =>
    friend.request.post("/api/v1/invitations/claim", {
      headers: { origin, "Idempotency-Key": key },
      data: { token },
    });
  const replays = await Promise.all([retry(invite), retry(invite)]);
  assert.equal(replays[0].status(), 200);
  assert.deepEqual(await replays[0].json(), await replays[1].json());
  assert.equal((await retry(crypto.randomUUID())).status(), 409);
  await friend.goto("/tickets");
  await friend.getByText("sara@example.com").waitFor();
  await review(friend);
  await friend.getByText("Sign out").click();
  await friend.waitForURL(`${origin}/`);
  await friend.goto("/tickets");
  await friend.getByText("Sign in to continue").waitFor();
  await friend.goto("/events/missing");
  await friend.getByText("Event not found").waitFor();
  assert.deepEqual(errors, []);
  console.log("Forwarded invite refused, guest claim, logout and error state passed");
} finally {
  await browser.close();
}

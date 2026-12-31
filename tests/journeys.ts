import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "playwright-core";

const mailbox = process.env.MAIL_URL ?? "http://127.0.0.1:4811";
export async function login(page: Page, email: string) {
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
export async function review(page: Page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log("Review layout");
  const result = await new AxeBuilder({ page }).analyze();
  for (const issue of result.violations) console.log(issue.id, issue.nodes[0].html.slice(0, 180));
  assert.deepEqual(
    result.violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => v.id),
    [],
  );
}

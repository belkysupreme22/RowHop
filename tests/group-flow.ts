import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium, type Page } from "playwright-core";
import { login, review } from "./journeys";

const baseURL = process.env.ORIGIN;
assert.equal(process.env.ROWHOP_ENV, "sandbox");
assert.ok(baseURL && new URL(baseURL).hostname === "127.0.0.1");
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--enable-unsafe-swiftshader"],
});
const errors: string[] = [];
async function phone() {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const p = await context.newPage();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const [host, a, b] = await Promise.all([phone(), phone(), phone()]);
const tap = (p: Page, name: string) => p.getByRole("button", { name, exact: true }).tap();
const emails = ["host", "one", "two"].map((x) => `${x}-${randomUUID()}@example.com`);
async function journey(football: boolean) {
  const title = football ? "Addis Derby" : "Umbra";
  await host.goto("/");
  await host.getByRole("button", { name: football ? /football/i : /cinema/i }).tap();
  await host.getByRole("heading", { name: title }).waitFor();
  await host.getByText("View event →").click();
  await tap(host, "Add ticket");
  await tap(host, "Add ticket");
  assert.equal(await host.locator(".step output").innerText(), "3");
  await tap(host, football ? "Choose section & seats" : "See times & seats");
  await tap(host, "Preview seats");
  await tap(host, "Plan with friends");
  if (!football) await login(host, emails[0]);
  for (const i of [1, 2]) {
    await host.getByLabel(`Friend ${i} name`).fill(i === 1 ? "Sara" : "Dani");
    await host.getByLabel(`Friend ${i} email`).fill(emails[i]);
  }
  await tap(host, "Create group");
  await tap(host, "Get group link");
  const link = await host.getByLabel("Private group link").inputValue();
  assert.ok(link.startsWith(`${baseURL}/join#`));
  const members = host.locator(".friend");
  const labels = await members
    .locator("p:first-of-type")
    .evaluateAll((list) =>
      list
        .filter((e) => e.parentElement?.className === "friend")
        .map((e) => e.textContent?.split(" · ETB")[0]),
    );
  console.log(title, "group created", labels);
  if (process.env.CAPTURE)
    await host.screenshot({
      path: `${process.env.CAPTURE}/group.png`,
      fullPage: true,
      mask: [host.getByLabel("Private group link")],
    });
  assert.ok(await host.getByText("Review seats").isDisabled());
  for (const [i, friend] of [a, b].entries()) {
    await friend.goto(link);
    await friend.getByRole("heading", { name: title }).waitFor();
    if (!football) await login(friend, emails[i + 1]);
    await tap(friend, "Accept invitation");
    await friend.getByText("I’m going").waitFor();
    const label = await friend.locator("h2").first().innerText();
    const id = label.split(" · ").pop();
    assert.ok(id);
    await friend.frameLocator("iframe").locator("#label").filter({ hasText: id }).waitFor();
    assert.ok(
      (await friend.locator(".friend").filter({ hasText: "You" }).innerText()).includes(
        labels[i + 1] ?? "missing",
      ),
    );
    if (i === 1) await review(friend);
    await tap(friend, i === 0 ? "Can’t make it" : "I’m going");
    await friend
      .locator(".friend")
      .filter({ hasText: "You" })
      .getByText(i === 0 ? "declined" : "going", { exact: true })
      .waitFor();
  }
  await host.getByText("2 going", { exact: true }).waitFor();
  const declined = members.filter({ hasText: "Sara" });
  await declined.getByText("declined", { exact: true }).waitFor();
  assert.ok(await host.getByText("Review seats").isDisabled());
  await declined.getByText(football ? "Release" : "Keep extra", { exact: true }).click();
  await host.getByText(football ? "Group of 2" : "3 going", { exact: true }).waitFor();
  await a.getByText(/This plan is unavailable/).waitFor();
  const accepted = members.filter({ hasText: "Dani" });
  await accepted.locator("summary").click();
  await accepted.getByText("Change seat", { exact: true }).click();
  const alternative = accepted.locator(".alternative").first();
  const next = (await alternative.innerText()).split(" · ETB")[0];
  await alternative.click();
  await accepted.getByText("waiting", { exact: true }).waitFor();
  await b.locator(".friend").filter({ hasText: "You" }).getByText(next, { exact: false }).waitFor();
  await tap(b, "I’m going");
  await accepted.getByText("going", { exact: true }).waitFor();
  await tap(host, "Review seats");
  await tap(host, "Hold seats");
  await host.getByText(/Seats held for/).waitFor();
  await b.getByText(/organiser is holding/).waitFor();
  assert.equal(await host.locator(".receipt .row").count(), football ? 3 : 4);
  await tap(host, "Release seats");
  await host.getByText("Seats released").waitFor();
  await b.getByText("I’m going").waitFor();
  await host.goto("/tickets");
  await host
    .getByText(new RegExp(`${title} · Group of`))
    .first()
    .click();
  await host.getByText("Cancel plan", { exact: true }).click();
  await tap(host, "Confirm cancellation");
  await b.getByText(/been cancelled/).waitFor();
  console.log(
    title,
    "three independent sessions, reply updates, hold, release, recovery and cancellation passed",
  );
}
try {
  await journey(false);
  await journey(true);
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(errors);
  for (const p of [host, a, b])
    console.log(
      new URL(p.url()).pathname,
      (await p.locator("body").innerText()).replace(/\S+@\S+/g, "guest").slice(0, 190),
    );
  throw e;
} finally {
  await browser.close();
}

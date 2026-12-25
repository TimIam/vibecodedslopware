/** Local verification: STOREFRONT_DEV=pglite PORT=3178 npm run dev
 * CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node tools/verify-studio-browser.mjs
 * Uses an isolated headless test browser, not an existing user profile.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = "http://localhost:3178";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1380, height: 850 } });
  const exceptions = [];
  page.on("pageerror", (error) => exceptions.push(String(error)));
  await page.goto(`${base}/admin/`);
  assert.equal(await page.request.get(`${base}/api/admin?view=mycology`).then((r) => r.status()), 401);
  await page.getByRole("button", { name: "Owner (fixture)" }).click();
  await page.getByRole("heading", { name: "Performance snapshot" }).waitFor();
  await page.locator('#focus-overview details[data-card="New paid web subscribers"] summary')
    .filter({ hasText: "7" }).waitFor();
  assert.equal(await page.locator("#focus-overview details").count(), 4);
  const remastered = page.locator('#focus-overview details[data-card="Remastered"]');
  await remastered.locator("summary").click();
  assert.equal(await remastered.locator("dd").filter({ hasText: "5866470" }).isVisible(), true);
  await page.getByRole("button", { name: "Steam", exact: true }).click();
  const tailwind = page.locator('#focus-steam details[data-card="Tailwind"]');
  await tailwind.locator("summary").click();
  assert.equal(await tailwind.getByText("Needs verification").isVisible(), true);
  assert.equal(await page.getByRole("heading", { name: "Performance snapshot" }).isVisible(), false);
  await page.getByRole("button", { name: "All stores", exact: true }).click();
  await page.getByRole("tab", { name: /Site traffic/ }).waitFor();
  assert.equal(await page.locator("#games").isVisible(), true);
  await page.getByRole("button", { name: "Sources", exact: true }).click();
  await page.getByText("Recent refreshes & imports", { exact: true }).click();
  assert.equal(await page.locator("#runs").isVisible(), true);
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  if (process.env.STUDIO_SCREENSHOT_ROOT) await page.screenshot({ path: `${process.env.STUDIO_SCREENSHOT_ROOT}/slop-desktop.png` });
  await page.setViewportSize({ width: 375, height: 812 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
  await page.getByRole("button", { name: "Mycology", exact: true }).click();
  await page.locator("#focus-mycology summary").click();
  assert.equal(await page.getByText("App Store / Play paid starts", { exact: true }).last().isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
  if (process.env.STUDIO_SCREENSHOT_ROOT) await page.screenshot({ path: `${process.env.STUDIO_SCREENSHOT_ROOT}/slop-mobile.png` });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Admin (fixture)" }).click();
  await page.getByRole("heading", { name: "Performance snapshot" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Mycology", exact: true }).isVisible(), false);
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem("storefront-session")).access);
  assert.equal((await page.request.get(`${base}/api/admin?view=mycology`, { headers: { Authorization: `Bearer ${token}` }})).status(), 403);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Signed in, not a member" }).click();
  await page.getByText("This account is signed in but is not on the storefront member list.").waitFor();
  assert.deepEqual(exceptions, []);
  console.log("Verified: owner, Admin/outsider gates, section tabs, expandable cards, desktop and 375px mobile.");
} finally { await browser.close(); }

import { createHmac } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

// Design review screenshots (light and dark, desktop and phone). Opt-in, because it writes files:
//   DESIGN_SCREENSHOTS=1 npx playwright test
// Runs after marketplace-flow.spec.js (files run in name order, one worker), so the agency has
// a request with an offer to compare.
test.skip(!process.env.DESIGN_SCREENSHOTS, 'Set DESIGN_SCREENSHOTS=1 to capture design screenshots.');

const PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo@12345';
const OUT = resolve(process.cwd(), 'design-screenshots');
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 375, height: 812 } };
let adminSecret = '';
let lastTotpWindow = 0;

// The API rejects a code reused within its 30-second window, so wait for a fresh one.
async function freshTotp(secret) {
  while (Math.floor(Date.now() / 30000) === lastTotpWindow) await new Promise((done) => setTimeout(done, 1000));
  lastTotpWindow = Math.floor(Date.now() / 30000);
  return totp(secret);
}

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', key).update(counter).digest();
  const offset = hash[hash.length - 1] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

async function open(browser, theme, viewport) {
  const context = await browser.newContext({ viewport: VIEWPORTS[viewport], colorScheme: theme, reducedMotion: 'reduce' });
  const page = await context.newPage();
  return { context, page };
}

async function shot(page, name) {
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await expect(page.locator('.skeleton')).toHaveCount(0, { timeout: 20000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: resolve(OUT, `${name}.png`), fullPage: false });
}

async function signIn(page, email, role) {
  await page.goto('/login');
  await page.getByRole('region', { name: 'Cookie notice' }).getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: new RegExp(`^${role}\\b`) }).click();
  await page.getByLabel('Business email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

for (const theme of ['light', 'dark']) {
  for (const viewport of Object.keys(VIEWPORTS)) {
    test(`design screenshots: ${theme} ${viewport}`, async ({ browser }) => {
      mkdirSync(OUT, { recursive: true });
      const suffix = `${theme}-${viewport}`;

      // Login (cookie notice visible on purpose).
      let { context, page } = await open(browser, theme, viewport);
      await page.goto('/login');
      await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
      await shot(page, `01-login-${suffix}`);

      // Agency overview, requests, comparison, skeleton state.
      await signIn(page, 'agency@demo.voyagehub.test', 'Travel agency');
      await expect(page).toHaveURL(/\/workspace\/agency\/overview/);
      await expect(page.locator('.skeleton')).toHaveCount(0);
      await shot(page, `02-agency-overview-${suffix}`);
      await page.getByLabel('Main navigation').getByRole('button', { name: 'Requests', exact: true }).click();
      await expect(page.locator('.skeleton')).toHaveCount(0);
      await shot(page, `03-requests-${suffix}`);
      const openRequest = page.getByRole('button', { name: /^Open .* request$/ }).first();
      if (await openRequest.count()) {
        await openRequest.click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await shot(page, `04-offer-comparison-${suffix}`);
        await page.keyboard.press('Escape');
      }
      await page.route('**/v1/marketplace/requests', async (route) => {
        await new Promise((done) => setTimeout(done, 4000));
        await route.continue();
      });
      await page.reload();
      await expect(page.locator('.skeleton').first()).toBeVisible();
      await page.waitForTimeout(200);
      await page.screenshot({ path: resolve(OUT, `05-skeleton-loading-${suffix}.png`) });
      await context.close();

      // Hotel availability.
      ({ context, page } = await open(browser, theme, viewport));
      await signIn(page, 'hotel@demo.voyagehub.test', 'Hotelier');
      await expect(page).toHaveURL(/\/workspace\/hotelier\/overview/);
      await page.getByLabel('Main navigation').getByRole('button', { name: 'Availability', exact: true }).click();
      await expect(page.locator('.skeleton')).toHaveCount(0);
      await shot(page, `06-hotel-availability-${suffix}`);
      await context.close();

      // Admin (enrols MFA the first time, then answers the challenge).
      ({ context, page } = await open(browser, theme, viewport));
      await signIn(page, 'admin@demo.voyagehub.test', 'Travel agency');
      await page.waitForURL(/mfa-setup|mfa-challenge|workspace\/admin/);
      if (page.url().includes('mfa-setup')) {
        await page.getByRole('button', { name: /Set up authenticator/ }).click();
        adminSecret = (await page.locator('.mfa-secret').innerText()).trim();
        await page.getByLabel('Six-digit authenticator code').fill(await freshTotp(adminSecret));
        await page.getByRole('button', { name: /Confirm and enable MFA/ }).click();
        await expect(page.locator('.mfa-recovery-codes')).toBeVisible();
        await page.goto('/workspace/admin/verification');
      } else if (page.url().includes('mfa-challenge')) {
        await page.locator('.auth-input input').first().fill(await freshTotp(adminSecret));
        await page.getByRole('button', { name: /Verify and continue/ }).click();
      }
      await expect(page).toHaveURL(/workspace\/admin/);
      await expect(page.locator('.skeleton')).toHaveCount(0, { timeout: 20000 });
      await shot(page, `07-admin-${suffix}`);
      await context.close();
    });
  }
}

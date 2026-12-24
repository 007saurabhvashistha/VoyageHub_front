import { expect, test } from '@playwright/test';

// Core marketplace flow against a fresh backend seeded with the demo accounts
// (see e2e/support/start-backend.mjs and VoyageHub_back/scripts/seed-demo.js).
const PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo@12345';
const AGENCY = { email: 'agency@demo.voyagehub.test', role: 'Travel agency' };
const DMC = { email: 'dmc@demo.voyagehub.test', role: 'DMC' };

function isoDate(daysFromToday) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function signIn(browser, account) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  // The fixed cookie notice sits above modal dialogs and would cover their action buttons.
  await page.getByRole('region', { name: 'Cookie notice' }).getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: new RegExp(`^${account.role}\\b`) }).click();
  await page.getByLabel('Business email').fill(account.email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/(agency|dmc|hotelier)\/overview/);
  return { context, page };
}

test('agency publishes a request, DMC offers, agency awards it', async ({ browser }) => {
  // 1. Agency creates and publishes an itinerary request for Jaipur (inside the DMC's Rajasthan coverage).
  const agency = await signIn(browser, AGENCY);
  await agency.page.getByRole('button', { name: 'New request' }).click();
  const requestDialog = agency.page.getByRole('dialog', { name: 'Create a trip request' });
  await requestDialog.getByRole('radio', { name: /Itinerary \/ package/ }).check();
  await requestDialog.getByRole('combobox', { name: 'Destination' }).fill('Jaipur');
  await requestDialog.getByRole('option', { name: /Jaipur/ }).first().click();
  await requestDialog.getByLabel('Arrival').fill(isoDate(30));
  await requestDialog.getByLabel('Departure').fill(isoDate(34));
  await requestDialog.getByRole('checkbox', { name: 'Hotel', exact: true }).check();
  await requestDialog.getByRole('checkbox', { name: 'Sightseeing', exact: true }).check();
  await requestDialog.getByRole('button', { name: 'Save draft and preview' }).click();

  const previewDialog = agency.page.getByRole('dialog', { name: 'Review seller-visible request' });
  await expect(previewDialog.getByText('Jaipur', { exact: false }).first()).toBeVisible();
  await previewDialog.getByRole('button', { name: 'Publish request' }).click();
  await expect(agency.page.getByText(/Published to [1-9]\d* verified sellers?\./)).toBeVisible();

  const requestRow = agency.page.getByRole('row').filter({ hasText: 'Jaipur' }).first();
  await expect(requestRow.getByText('Open', { exact: true })).toBeVisible();
  const rowText = await requestRow.innerText();
  const requestCode = rowText.match(/\bLX-[0-9A-F]{8}\b/)?.[0];
  expect(requestCode, `request code in row: ${rowText}`).toBeTruthy();

  // 2. DMC sees the matching request and submits an offer.
  const dmc = await signIn(browser, DMC);
  await dmc.page.getByLabel('Main navigation').getByRole('button', { name: 'Matching requests', exact: true }).click();
  const lead = dmc.page.locator('article').filter({ hasText: requestCode });
  await expect(lead).toBeVisible();
  await lead.getByRole('button', { name: /Prepare offer/ }).click();
  const offerDialog = dmc.page.getByRole('dialog', { name: 'Prepare an offer' });
  await offerDialog.getByLabel('Total package price').fill('85000');
  await offerDialog.getByRole('button', { name: 'Submit offer' }).click();
  await expect(dmc.page.getByText('Offer submitted to the requesting agency.')).toBeVisible();
  await expect(lead.getByRole('button', { name: /Offer submitted/ })).toBeDisabled();

  // 3. Agency opens the comparison and awards the DMC offer.
  await agency.page.reload();
  await agency.page.getByLabel('Main navigation').getByRole('button', { name: 'Requests', exact: true }).click();
  const openRow = agency.page.getByRole('row').filter({ hasText: requestCode });
  await expect(openRow.getByText('01', { exact: true })).toBeVisible();
  await openRow.getByRole('button', { name: 'Open Jaipur request' }).click();
  const comparison = agency.page.getByRole('dialog', { name: 'Jaipur offers' });
  await expect(comparison.getByText('Demo Rajasthan Journeys DMC').first()).toBeVisible();
  await comparison.getByRole('button', { name: 'Award offer' }).click();
  await comparison.getByRole('button', { name: 'Confirm award' }).click();

  // 4. The award is visible to the agency and the DMC.
  await expect(agency.page.getByText(/Offer awarded\./)).toBeVisible();
  await expect(agency.page.getByRole('row').filter({ hasText: requestCode }).getByText('Awarded', { exact: true })).toBeVisible();

  await dmc.page.reload();
  await dmc.page.getByLabel('Main navigation').getByRole('button', { name: 'My offers', exact: true }).click();
  const wonRow = dmc.page.getByRole('row').filter({ hasText: requestCode });
  await expect(wonRow.getByText('accepted')).toBeVisible();

  await agency.context.close();
  await dmc.context.close();
});

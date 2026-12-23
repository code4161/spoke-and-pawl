// Buys, books and refunds in Chrome with a virtual passkey, once with the assistant and once without it. The wallet
// is played, so this proves the shop's side and not a real model's judgement.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const SHOTS = process.argv[2] ?? 'test-results';
const picture = async (place, name) => { await place.scrollIntoViewIfNeeded(); await place.page().waitForTimeout(600); await place.screenshot({ path: `${SHOTS}/${name}.png` }); };

const BASE = process.env.SHOP_URL ?? 'http://localhost:4610';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const browser = await chromium.launch({ channel: 'chrome' });

let visitors = 0;
async function visitor(arm, script) {
  const context = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 },
    extraHTTPHeaders: { 'x-real-ip': `198.51.100.${visitors += 1}` } });
  // Test pages send TensorPass no visits, which would count as real ones and meet its limit.
  await context.route('https://plan.tensorpass.app/**', (route) => route.fulfill({ status: 204 }));
  await context.route('**/api/visit', async (route) => {
    // Asked for as a preview, so a run against the live shop never counts in its results.
    const response = await route.fetch({ postData: '{"preview":true}', maxRetries: 2 });
    await route.fulfill({ response, json: { ...await response.json(), arm } });
  });
  if (script) {
    await context.addInitScript((answers) => {
      const link = { connected: true, providerName: 'Claude', model: 'played' };
      Object.assign(window, { aiwallet: {
        isAIWallet: true, host: 'extension', onLink: () => () => undefined,
        request: async (method, params, onEvent) => {
          if (method !== 'chat') return method === 'status' || method === 'connect' ? link : {};
          const last = params.messages.at(-1);
          const text = typeof last.content === 'string' ? last.content : JSON.stringify(last.content);
          onEvent?.({ kind: 'start', providerName: 'Claude', model: 'played' });
          const call = last.role === 'user' ? answers.find((entry) => text.includes(entry.when))?.call : null;
          const content = call ? '' : `Result: ${text.replace(/<[^>]*>/g, '').slice(0, 300)}`;
          if (content) onEvent?.({ kind: 'text', delta: content });
          return { message: { role: 'assistant', content, ...(call ? { toolCalls: [{ id: crypto.randomUUID(), ...call }] } : {}) },
            finishReason: call ? 'toolCalls' : 'stop', model: 'played' };
        } } });
    }, script);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(`${BASE}/account`);
  await page.getByRole('button', { name: 'Create my account' }).click();
  await page.getByText('You are signed in.').waitFor();
  return page;
}
const ordersOf = (page) => page.evaluate(async () => (await fetch('/api/shop/orders', { method: 'POST', body: '{}' })).json());
const ask = async (page, question) => { const box = page.locator('.aic-field-input:visible'); await box.fill(question); await box.press('Enter'); };
const nextOpenDay = (ahead) => { const day = new Date(Date.now() + ahead * 86_400_000); if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1); return day.toISOString().slice(0, 10); };

async function withoutAssistant() {
  const page = await visitor('control');
  await page.goto(BASE);
  await page.locator('.bike').getByRole('button', { name: 'Speeds' }).click();
  await page.keyboard.type('11');
  assert.equal(await page.locator('.bike .sprocket').count(), 11, 'the drawing shows the rider\'s own sprockets');
  await page.getByRole('button', { name: 'Show what fits' }).click();
  await page.locator('.cards').getByRole('link', { name: '11-speed chain' }).click();
  await page.getByRole('button', { name: 'Order with your passkey' }).click();
  await page.getByText('Ordered. The total is €29.00.').waitFor();
  assert.equal(await page.locator('[class*="aic-"]').count(), 0, 'the control group sees no assistant');
  await page.goto(`${BASE}/workshop`);
  await page.locator('.days label').first().waitFor();
  const wanted = page.locator(`.days input[value="${nextOpenDay(3)}"]`);
  if (await wanted.count() === 0) await page.locator('.month button').last().click();
  await wanted.check({ force: true });
  await page.locator('.hours label').filter({ hasText: '10:00' }).locator('input').check({ force: true });
  await page.getByRole('button', { name: 'Book the bench' }).click();
  await page.getByText('Booked for').waitFor();
  await page.locator('.hours label').filter({ hasText: '10:00' }).getByText('1 free').waitFor();
  await page.goto(`${BASE}/account`);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByText('No repairs booked.').waitFor();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  await page.goto(`${BASE}/workshop`);
  await page.locator('.hours label').filter({ hasText: '14:00' }).locator('input').check({ force: true });
  await page.getByRole('link', { name: 'Create an account or sign in' }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(`${BASE}/workshop`);
  await page.getByLabel('What needs repair').waitFor();
  assert.match(await page.locator('.hours :checked').inputValue(), /T14:00/, 'the chosen hour is kept');
  await page.goto(`${BASE}/account`);
  await page.getByText('1 × CH-11').waitFor();
  return 'without the assistant: fit on the drawing, order, booking and its cancelling, sign out and in again';
}

async function withAssistant() {
  const page = await visitor('assistant', [
    { when: 'Buy two', call: { name: 'place_order', arguments: { sku: 'CH-12', quantity: 2 } } },
    { when: 'Book it', call: { name: 'book_repair', arguments: { slot: `${nextOpenDay(5)}T11:00:00Z`, note: 'chain' } } },
  ]);
  await page.goto(`${BASE}/ask`);
  await ask(page, 'Buy two chains');
  const card = page.locator('.aic-approval');
  await card.getByRole('button', { name: 'Decline' }).click();
  await page.locator('.aic-answer').first().waitFor();
  assert.equal((await ordersOf(page)).length, 0, 'a declined order runs nothing');
  await ask(page, 'Buy two chains');
  const order = page.locator('.aic-approval').last();
  await order.getByText('12-speed chain').waitFor();
  await order.getByText('€78.00').waitFor();
  await picture(order, 'approval');
  await page.locator('.aic-approval').last().getByRole('button', { name: /passkey/i }).click();
  await page.locator('.aic-answer').nth(1).waitFor();
  const orders = await ordersOf(page);
  assert.deepEqual(orders.map((order) => [order.sku, order.quantity, order.total_cents]), [['CH-12', 2, 7800]]);
  await ask(page, 'Book it');
  await page.locator('.aic-approval').last().getByText(/11:00/).waitFor();
  await picture(page.locator('.aic-approval').last(), 'booking');
  await page.locator('.aic-approval').last().getByRole('button', { name: 'Approve', exact: true }).click();
  await page.locator('.aic-answer').nth(2).filter({ hasText: 'bench' }).waitFor();
  await page.goto(`${BASE}/account`);
  await page.getByRole('button', { name: 'Refund' }).click();
  await page.getByText('The workshop manager will decide').waitFor();
  const staff = await browser.newPage({ userAgent: UA });
  await staff.goto(`${BASE}/staff`);
  await staff.waitForTimeout(500);
  await staff.getByLabel('Staff code').fill(process.env.STAFF_CODE ?? 'local-desk');
  await staff.getByRole('button', { name: 'Open the desk' }).click();
  await staff.getByRole('listitem').filter({ hasText: '2 × CH-12' }).first().getByRole('button', { name: 'Refund' }).click();
  await staff.waitForTimeout(800);
  assert.equal((await ordersOf(page))[0].status, 'refunded');
  return 'with the assistant: declined order, passkey order, booking and staff refund';
}
// The home page's search bar, in Hebrew: the played wallet asks for a fit check and the shop's own card shows the verdict.
async function searchInHebrew() {
  const page = await visitor('assistant', [
    { when: 'שרשרת', call: { name: 'check_fit', arguments: { sku: 'CH-11', bike: { speeds: 11 } } } }]);
  await page.goto(`${BASE}/he`);
  const bar = page.locator('.aic-search-input');
  await bar.fill('איזו שרשרת מתאימה?');
  await bar.press('Enter');
  const card = page.locator('.fit-cards li');
  await card.getByText('מתאים', { exact: true }).waitFor();
  await card.getByRole('link', { name: 'שרשרת 11 הילוכים' }).click();
  await page.waitForURL(`${BASE}/he/parts/CH-11`);
  await page.getByRole('heading', { level: 1, name: 'שרשרת 11 הילוכים' }).waitFor();
  await page.goto(`${BASE}/he/parts?q=${encodeURIComponent('שרשרת')}`);
  assert.equal(await page.locator('.cards li').count(), 2);
  await page.locator('.languages summary').click();
  await page.getByRole('link', { name: 'Français' }).click();
  await page.waitForURL(`${BASE}/fr/parts`);
  await page.getByRole('heading', { name: 'Pièces' }).waitFor();
  assert.deepEqual(await page.evaluate(() => [document.documentElement.lang, document.dir]), ['fr', 'ltr']);
  assert.equal((await page.goto(`${BASE}/fr/nothing-here`)).status(), 404);
  await page.getByText('Cette page n’existe pas.').waitFor();
  return 'in Hebrew and French: AI search with the fit card, search by local name, language links';
}
// The other ways in: the docked panel, the full page, the OpenAI SDK through the wallet, and the page without React.
async function otherForms() {
  const page = await visitor('assistant', [{ when: 'worn', call: { name: 'check_fit', arguments: { sku: 'CH-11', bike: { speeds: 11 } } } }]);
  await page.goto(`${BASE}/workshop`);
  await page.locator('.aic-panel').waitFor({ state: 'attached' });
  const field = page.getByLabel('What needs repair');
  await field.fill('it goes crunch when i pedal');
  await page.getByRole('button', { name: 'Write it for the mechanic' }).click();
  await page.locator('.note-help [role=status]').getByText('crunch').waitFor();
  assert.equal(await field.inputValue(), 'it goes crunch when i pedal', 'the rider\'s words stay until they choose');
  await page.getByRole('button', { name: 'Use this text' }).click();
  assert.match(await field.inputValue(), /^Result: /);
  await page.goto(`${BASE}/ask`);
  await page.getByRole('button', { name: 'Open in full screen' }).click();
  await page.getByRole('dialog', { name: 'Ask about the fit' }).waitFor();
  await page.goto(`${BASE}/club`);
  const club = page.locator('aiconnect-chat .aic-field-input');
  await club.fill('My chain is worn');
  await club.press('Enter');
  await page.locator('aiconnect-chat .aic-answer').filter({ hasText: 'fits' }).first().waitFor();
  const control = await visitor('control');
  await control.goto(`${BASE}/club`);
  await control.waitForTimeout(800);
  assert.equal(await control.locator('aiconnect-chat').count(), 0, 'the control group meets no assistant on the club page');
  return 'panel, full page, repair note through the OpenAI SDK, and the page without React';
}
let failed = false;
for (const result of await Promise.allSettled([withoutAssistant(), withAssistant(), searchInHebrew(), otherForms()])) {
  if (result.status === 'fulfilled') console.log('PASS', result.value);
  else { failed = true; console.log('FAIL', String(result.reason.stack ?? result.reason).slice(0, 1500)); }
}
await browser.close();
process.exitCode = failed ? 1 : 0;

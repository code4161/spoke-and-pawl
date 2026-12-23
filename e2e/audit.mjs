// Opens every page at a desktop and a phone size and fails on what a visitor would notice.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE = 'http://localhost:4610', SHOTS = process.argv[2] ?? 'test-results';
mkdirSync(SHOTS, { recursive: true });
const PAGES = ['/', '/parts', '/parts/CS-HG11R', '/ask', '/workshop', '/account', '/staff'];
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const browser = await chromium.launch({ channel: 'chrome' });
const faults = [];

async function audit(size, viewport) {
  const context = await browser.newContext({ viewport, userAgent: UA, hasTouch: size === 'phone' });
  // Test pages send TensorPass no visits, which would count as real ones and meet its limit.
  await context.route('https://plan.tensorpass.app/**', (route) => route.fulfill({ status: 204 }));
  // The assistant's group is fixed here so its pages are always the ones audited.
  await context.route('**/api/visit', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), arm: 'assistant' } });
  });
  await Promise.all(PAGES.map(async (path) => {
    const page = await context.newPage();
    const fault = (text) => faults.push(`${size} ${path}: ${text}`);
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) fault(`console ${message.text().slice(0, 240)}`); });
    page.on('response', (response) => { if (response.status() >= 400) fault(`${response.status()} ${response.url().slice(0, 120)}`); });
    page.on('pageerror', (error) => fault(`error ${error.message}`));
    await page.goto(BASE + path);
    await page.waitForTimeout(2500);
    const seen = await page.evaluate(() => {
      const shown = (element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0; };
      const name = (element) => `${element.tagName.toLowerCase()} "${(element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;
      const controls = [...document.querySelectorAll('a[href], button:not(:disabled)')].filter(shown);
      return {
        wide: document.documentElement.scrollWidth - innerWidth,
        pointer: controls.filter((element) => getComputedStyle(element).cursor !== 'pointer').map(name),
        small: controls.filter((element) => element.closest('header, main') && !element.closest('[class*="aic"]') && !element.closest('p')
          && element.getBoundingClientRect().height < 43.5).map(name),
        headings: document.querySelectorAll('h1').length,
        unnamed: controls.filter((element) => !(element.textContent.trim() || element.getAttribute('aria-label') || element.title)).length,
      };
    });
    if (seen.wide > 0) fault(`scrolls sideways by ${seen.wide}px`);
    if (seen.headings !== 1) fault(`${seen.headings} main headings`);
    if (seen.unnamed) fault(`${seen.unnamed} controls without a name`);
    for (const item of seen.pointer) fault(`no hand cursor on ${item}`);
    for (const item of seen.small) fault(`small touch target ${item}`);
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => { const style = getComputedStyle(document.activeElement); return style.outlineStyle !== 'none' || style.boxShadow !== 'none'; });
    if (!ring) fault('no visible keyboard focus');
    await page.screenshot({ path: `${SHOTS}/${size}${path.replaceAll('/', '_')}.png` });
    await page.close();
  }));
  await context.close();
}
await Promise.all([audit('desktop', { width: 1280, height: 800 }), audit('phone', { width: 390, height: 844 })]);
await browser.close();
console.log(faults.length ? [...new Set(faults)].join('\n') : 'No faults.');
process.exitCode = faults.length ? 1 : 0;

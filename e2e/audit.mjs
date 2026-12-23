// Opens every page at a desktop and a phone size and fails on what a visitor would notice.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE = 'http://localhost:4610', SHOTS = process.argv[2] ?? 'test-results';
mkdirSync(SHOTS, { recursive: true });
const PAGES = ['/', '/parts', '/parts/CS-HG11R', '/ask', '/workshop', '/account', '/staff', '/results'];
const LANGUAGES = { en: 'ltr', fr: 'ltr', he: 'rtl', ar: 'rtl', zh: 'ltr' };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const browser = await chromium.launch({ channel: 'chrome' });
const faults = [];

let visitors = 0;
async function audit(size, viewport, language) {
  // Each run is a visitor with an address of its own, as the host would report it, so they do not share one limit.
  const context = await browser.newContext({ viewport, userAgent: UA, hasTouch: size === 'phone',
    extraHTTPHeaders: { 'x-real-ip': `192.0.2.${visitors += 1}` } });
  // Test pages send TensorPass no visits, which would count as real ones and meet its limit.
  await context.route('https://plan.tensorpass.app/**', (route) => route.fulfill({ status: 204 }));
  // The assistant's group is fixed here so its pages are always the ones audited.
  await context.route('**/api/visit', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), arm: 'assistant' } });
  });
  await Promise.all(PAGES.map((path) => (language === 'en' ? path : `/${language}${path === '/' ? '' : path}`)).map(async (path) => {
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
        language: document.documentElement.lang, direction: getComputedStyle(document.body).direction,
        module: document.querySelector('.aic-module')?.getAttribute('dir') ?? null,
        // The size as drawn: its first digit must stand left of its last one.
        flipped: [...document.querySelectorAll('h1, .parts a')].flatMap((element) => [...element.childNodes])
          .filter((node) => node.nodeType === 3 && /\d+-\d+/.test(node.data)).filter((node) => {
            const { index, 0: size } = /\d+-\d+/.exec(node.data);
            const left = (at) => { const range = document.createRange(); range.setStart(node, at); range.setEnd(node, at + 1); return range.getBoundingClientRect(); };
            const first = left(index), last = left(index + size.length - 1);
            return Math.abs(first.top - last.top) < 4 && first.left > last.left;
          }).map((node) => node.data),
        headings: document.querySelectorAll('h1').length,
        unnamed: controls.filter((element) => !(element.textContent.trim() || element.getAttribute('aria-label') || element.title)).length,
      };
    });
    if (seen.language !== language || seen.direction !== LANGUAGES[language]) fault(`shown as ${seen.language}, ${seen.direction}`);
    if (seen.module && seen.module !== LANGUAGES[language]) fault(`the assistant reads ${seen.module}`);
    for (const item of seen.flipped) fault(`size drawn backwards: ${item}`);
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
for (const group of [['en', 'he', 'zh'], ['fr', 'ar']]) {
  await Promise.all(group.flatMap((language) => [
    audit('desktop', { width: 1280, height: 800 }, language), audit('phone', { width: 390, height: 844 }, language)]));
}
await browser.close();
console.log(faults.length ? [...new Set(faults)].join('\n') : 'No faults.');
process.exitCode = faults.length ? 1 : 0;

// Opens every page at a desktop and a phone size and fails on what a visitor would notice.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE = process.env.SHOP_URL ?? 'http://localhost:4610', SHOTS = process.argv[2] ?? 'test-results';
mkdirSync(SHOTS, { recursive: true });
const PAGES = ['/', '/parts', '/parts?q=zzz', '/parts/CS-HG11R', '/ask', '/workshop', '/account', '/staff', '/results', '/club'];
const LANGUAGES = { en: 'ltr', fr: 'ltr', he: 'rtl', ar: 'rtl', zh: 'ltr' };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const browser = await chromium.launch({ channel: 'chrome' });
const faults = [];

// A connection that never opens is tried again, as a visitor would. An answer with an error status is still a fault.
async function again(work) {
  for (let tries = 1; ; tries += 1) {
    try { return await work(); } catch (error) { if (tries === 3 || !/Timeout|net::|ECONN|socket/i.test(String(error))) throw error; }
  }
}
let visitors = 0;
async function audit(size, viewport, language) {
  // Each run is a visitor with an address of its own, as the host would report it, so they do not share one limit.
  const context = await browser.newContext({ viewport, userAgent: UA, hasTouch: size === 'phone',
    extraHTTPHeaders: { 'x-real-ip': `192.0.2.${visitors += 1}` } });
  // Test pages send TensorPass no visits, which would count as real ones and meet its limit.
  await context.route('https://plan.tensorpass.app/**', (route) => route.fulfill({ status: 204 }));
  // The assistant's group is fixed here so its pages are always the ones audited.
  const visits = new Map();
  await context.route('**/api/visit', (route) => {
    const visit = (async () => {
      // Asked for as a preview, so a run against the live shop never counts in its results.
      const response = await again(() => route.fetch({ postData: '{"preview":true}', maxRetries: 2, timeout: 10_000 }));
      await route.fulfill({ response, json: { ...await response.json(), arm: 'assistant' } });
    })();
    const page = route.request().frame().page();
    visits.set(page, [...visits.get(page) ?? [], visit]);
    return visit;
  });
  await Promise.all(PAGES.filter((path) => path !== '/club' || language === 'en').map((path) => (language === 'en' ? path : `/${language}${path === '/' ? '' : path}`)).map(async (path) => {
    const page = await context.newPage();
    const fault = (text) => faults.push(`${size} ${path}: ${text}`);
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) fault(`console ${message.text().slice(0, 240)}`); });
    page.on('response', (response) => { if (response.status() >= 400) fault(`${response.status()} ${response.url().slice(0, 120)}`); });
    page.on('pageerror', (error) => fault(`error ${error.message}`));
    await again(() => page.goto(BASE + path, { timeout: 20_000 }));
    // The partner page's script comes after the page, and its warnings with it.
    if (path === '/club') await again(() => page.locator('.aic-field-input').waitFor({ timeout: 15_000 }).catch(async (error) => { await page.reload(); throw error; }));
    // The assistant appears once the visit is answered, which can take longer on the live shop.
    await page.waitForTimeout(500);
    await Promise.all(visits.get(page) ?? []);
    await page.waitForTimeout(2000);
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
        flipped: [...document.querySelectorAll('h1, .cards strong')].flatMap((element) => [...element.childNodes])
          .filter((node) => node.nodeType === 3 && /\d+-\u2060?\d+/.test(node.data)).filter((node) => {
            const { index, 0: size } = /\d+-\u2060?\d+/.exec(node.data);
            const left = (at) => { const range = document.createRange(); range.setStart(node, at); range.setEnd(node, at + 1); return range.getBoundingClientRect(); };
            const first = left(index), last = left(index + size.length - 1);
            return Math.abs(first.top - last.top) < 4 && first.left > last.left;
          }).map((node) => node.data),
        // The site's own text against the nearest solid colour behind it, by the WCAG formula.
        faint: [...document.querySelectorAll('body *')].filter((element) => shown(element) && !element.closest('[class*="aic"], svg, option, :disabled, [type=radio]:disabled + span')
          && [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim())).flatMap((element) => {
          const rgb = (value) => value.match(/[\d.]+/g).map(Number);
          const light = ([r, g, b]) => [r, g, b].map((v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
          let behind = element;
          while (behind && rgb(getComputedStyle(behind).backgroundColor)[3] === 0) behind = behind.parentElement;
          const style = getComputedStyle(element), [a, b] = [light(rgb(style.color)), light(behind ? rgb(getComputedStyle(behind).backgroundColor) : [255, 255, 255])];
          const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05), size = parseFloat(style.fontSize);
          return ratio < (size >= 24 || (size >= 18.66 && style.fontWeight >= 700) ? 3 : 4.5) ? [`${name(element)} ${ratio.toFixed(2)}`] : [];
        }),
        clipped: [...document.querySelectorAll('.aic-field-input')].filter((element) => shown(element) && element.scrollHeight > element.clientHeight + 2).length,
        loud: [...document.querySelectorAll('button.quiet, button.link')].filter((element) => getComputedStyle(element).backgroundColor !== 'rgba(0, 0, 0, 0)').map(name),
        headings: document.querySelectorAll('h1').length,
        unnamed: controls.filter((element) => !(element.textContent.trim() || element.getAttribute('aria-label') || element.title)).length,
      };
    });
    if (seen.language !== language || seen.direction !== LANGUAGES[language]) fault(`shown as ${seen.language}, ${seen.direction}`);
    if (seen.module && seen.module !== LANGUAGES[language]) fault(`the assistant reads ${seen.module}`);
    for (const item of seen.flipped) fault(`size drawn backwards: ${item}`);
    for (const item of seen.faint) fault(`faint text ${item}`);
    if (seen.clipped) fault('the question hint is cut off');
    for (const item of seen.loud) fault(`second choice drawn as the first: ${item}`);
    if (seen.wide > 0) fault(`scrolls sideways by ${seen.wide}px`);
    if (seen.headings !== 1) fault(`${seen.headings} main headings`);
    if (seen.unnamed) fault(`${seen.unnamed} controls without a name`);
    for (const item of seen.pointer) fault(`no hand cursor on ${item}`);
    for (const item of seen.small) fault(`small touch target ${item}`);
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => { const style = getComputedStyle(document.activeElement); return style.outlineStyle !== 'none' || style.boxShadow !== 'none'; });
    if (!ring) fault('no visible keyboard focus');
    await page.screenshot({ path: `${SHOTS}/${size}${path.replaceAll(/[/?=]/g, '_')}.png` });
    await page.close();
  }));
  await context.close();
}
const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
if (process.env.SHOP_URL?.startsWith('https:')) {
  // The live shop sees one address here and allows it 60 requests a minute, so the runs take turns.
  for (const language of Object.keys(LANGUAGES)) {
    await Promise.all(Object.entries(SIZES).map(([size, viewport]) => audit(size, viewport, language)));
    await new Promise((resolve) => setTimeout(resolve, 20_000));
  }
} else {
  for (const group of [['en', 'he', 'zh'], ['fr', 'ar']]) {
    await Promise.all(group.flatMap((language) => Object.entries(SIZES).map(([size, viewport]) => audit(size, viewport, language))));
  }
}
await browser.close();
console.log(faults.length ? [...new Set(faults)].join('\n') : 'No faults.');
process.exitCode = faults.length ? 1 : 0;

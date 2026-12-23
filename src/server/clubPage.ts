// A plain HTML page with no React and no build step, as a partner's site would have: a cycling club that sends its
// members to the shop. One script adds the assistant. The page asks for the visitor's group first, so a visitor of the
// group without the assistant meets none here either.
import { chatPolicy } from '../components/chatPolicy.ts';
import { en } from '../i18n/en.ts';

const attribute = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const READ_ONLY = { ...chatPolicy, visibleTools: ['search_parts', 'check_fit'] };
const SYSTEM = `${chatPolicy.instructions}\nThe rider is on the page of a cycling club. Orders and bookings happen in the shop at /parts and /workshop: send them there.`;

export const clubPage = (nonce: string, siteKey: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sunday ride checklist | Freewheel Club</title>
<meta name="robots" content="noindex">
<style>
:root { --aic-font: inherit; --aic-accent: #16325c; --aic-ink: #14213a; --aic-focus: #b3261e; --aic-inline-height: 36rem; color-scheme: light; }
* { box-sizing: border-box; } body { margin: 0; background: #fff; color: #14213a; font: 1.0625rem/1.6 Georgia, "Times New Roman", serif; }
header { background: #f5c518; padding: 1.5rem max(1.25rem, calc((100vw - 68rem) / 2)); } header p { margin: 0; font-weight: 700; }
h1 { margin: 2rem 0 .5rem; font-size: clamp(2.25rem, 6vw, 4rem); line-height: 1.05; } h2 { margin: 0 0 1rem; font-size: 1.75rem; line-height: 1.2; text-wrap: balance; }
main { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 3rem; padding: 3rem max(1.25rem, calc((100vw - 68rem) / 2)); align-items: start; }
main > * { min-width: 0; } li { margin-bottom: .75rem; } a { color: #16325c; } :focus-visible { outline: 3px solid #b3261e; outline-offset: 3px; }
.shop { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; } small { display: block; margin-top: 2rem; font-size: .9375rem; }
</style>
</head>
<body>
<header><p>Freewheel Club</p><h1>Sunday ride checklist</h1></header>
<main>
<section>
<h2>Before you leave</h2>
<ul><li>Spin both wheels. The brakes must not rub.</li><li>Squeeze each brake lever hard. It must stop before the bar.</li><li>Look along the tyres for cuts and glass.</li><li>Shift through every gear once.</li></ul>
<a class="shop" href="/parts">Parts and repairs at Spoke &amp; Pawl</a>
<small>A made-up club, here to show the shop's assistant on a site without React.</small>
</section>
<section id="ask"></section>
</main>
<template id="chat"><h2>Something worn? Ask which part fits</h2>
<aiconnect-chat variant="inline" mcp="/api/mcp" credit site-key="${attribute(siteKey)}" heading="Spoke &amp; Pawl"
 system="${attribute(SYSTEM)}" placeholder="${attribute(en.chat.placeholder)}" suggestions="${attribute(JSON.stringify(en.chat.suggestions))}"
 tool-labels="${attribute(JSON.stringify(en.tools))}" guards="${attribute(JSON.stringify(READ_ONLY))}"></aiconnect-chat></template>
<script nonce="${attribute(nonce)}">
fetch('/api/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  .then(function (answer) { return answer.json(); })
  .then(function (visit) {
    if (visit.arm !== 'assistant') return;
    document.getElementById('ask').append(document.getElementById('chat').content.cloneNode(true));
    var script = document.createElement('script');
    script.src = '/vendor/aiconnect-elements.js';
    script.dataset.siteKey = ${JSON.stringify(siteKey).replaceAll('<', '\\u003c')};
    document.head.append(script);
  });
</script>
</body>
</html>`;

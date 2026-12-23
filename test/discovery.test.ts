import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AI_CATALOG_PATH, discoverMcpServer } from '@tensorpass/aiconnect';
import { aiCatalog, CARD_PATH, serverCard } from '../src/server/discovery.ts';

const site = 'https://fit.example';
const fetch = async (url: string | URL) => {
  const { pathname } = new URL(String(url));
  return pathname === CARD_PATH ? serverCard(site) : pathname === AI_CATALOG_PATH ? aiCatalog(site) : new Response('', { status: 404 });
};
test('an app finds the shop\'s tools from the page and from the domain', async () => {
  for (const links of [[`${site}${CARD_PATH}`], []]) {
    const found = await discoverMcpServer({ origin: site, links, fetch });
    assert.equal(found?.endpoint, `${site}/api/mcp`);
    assert.equal(found?.found, links.length ? 'link' : 'catalog');
  }
});

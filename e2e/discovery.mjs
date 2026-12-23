// Finds the running shop the way an app does, then connects and checks a part with what it found.
import assert from 'node:assert/strict';
import { discoverMcpServer, McpToolSource } from '@tensorpass/aiconnect';

const origin = process.env.SHOP_URL ?? 'http://localhost:4610';
const page = await (await fetch(`${origin}/fr/parts`)).text();
const link = /<link rel="mcp"[^>]* href="([^"]+)"/.exec(page)?.[1];
assert.ok(link, 'the page names its server card');
for (const links of [[new URL(link, origin).href], []]) {
  const found = await discoverMcpServer({ origin, links });
  assert.equal(found?.endpoint, `${origin}/api/mcp`);
  const tools = new McpToolSource(found.endpoint, found.title);
  assert.deepEqual((await tools.listTools()).map((tool) => tool.name).sort(), ['check_fit', 'search_parts']);
  const answer = JSON.parse(await tools.callTool('check_fit', { sku: 'CS-MS12', bike: { speeds: 11 } }));
  assert.equal(answer.verdict, 'does_not_fit');
  assert.deepEqual(answer.checks.map((check) => check.property), ['speeds']);
}
console.log('PASS an app finds the shop, sees only the public tools and checks a part');

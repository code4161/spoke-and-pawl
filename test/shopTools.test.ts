import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiConnect, ToolSource } from '@tensorpass/aiconnect';
import { shopTools } from '../src/components/shopTools.ts';

const at = (status: string) => ({ status }) as AiConnect['state'];
const played = () => {
  const opened: string[] = [], called: string[] = [];
  const open = async (address: string): Promise<ToolSource> => {
    opened.push(address);
    return { listTools: async () => [], callTool: async (name) => { called.push(`${address} ${name}`); return ''; } };
  };
  return { opened, called, open };
};

test('free answers reach the public tools alone, and the rider\'s own AI opens the rest', async () => {
  const client = { state: at('noWallet') }, { called, open } = played();
  const tools = shopTools(client, open);
  await tools.callTool('list_my_orders', {});
  client.state = at('connected');
  await tools.callTool('list_my_orders', {});
  client.state = at('noWallet');
  await tools.callTool('list_my_orders', {});
  assert.deepEqual(called, ['/api/mcp/public list_my_orders', '/api/mcp list_my_orders', '/api/mcp/public list_my_orders']);
});

test('no state but a connected account opens the orders', async () => {
  for (const status of ['checking', 'disconnected', 'connecting', 'signingIn', 'error']) {
    const { opened, open } = played();
    await shopTools({ state: at(status) }, open).listTools();
    assert.deepEqual(opened, ['/api/mcp/public'], status);
  }
});

test('tools that fail to load are tried again at the next question', async () => {
  let tries = 0;
  const tools = shopTools({ state: at('connected') }, async () => {
    tries += 1;
    if (tries === 1) throw new Error('offline');
    return { listTools: async () => [], callTool: async () => '' };
  });
  await assert.rejects(tools.listTools(), { code: 'site_tools_failed' });
  assert.deepEqual(await tools.listTools(), []);
});

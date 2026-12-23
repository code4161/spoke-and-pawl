// The documents that let an app or an agent find the shop's MCP server from the shop's address alone.
import { AI_CATALOG_TYPE, SERVER_CARD_TYPE } from '@tensorpass/aiconnect';

export const CARD_PATH = '/api/mcp/server-card';
const json = (body: unknown, type: string) => new Response(JSON.stringify(body), { headers: {
  'Content-Type': type, 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' } });

export const serverCard = (siteUrl: string) => json({
  $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
  name: `${new URL(siteUrl).hostname}/parts`, version: '0.1.0', title: 'Spoke & Pawl',
  description: 'Search bike parts and check whether one fits a bike. A demonstration shop: nothing is sold or shipped.',
  remotes: [{ type: 'streamable-http', url: new URL('/api/mcp', siteUrl).href }],
}, SERVER_CARD_TYPE);

export const aiCatalog = (siteUrl: string) => json({
  specVersion: '1.0',
  entries: [{ identifier: `urn:air:${new URL(siteUrl).hostname}:mcp:parts`, displayName: 'Spoke & Pawl',
    type: SERVER_CARD_TYPE, url: new URL(CARD_PATH, siteUrl).href }],
}, AI_CATALOG_TYPE);

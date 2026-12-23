import { WalletRequestError } from '@tensorpass/aiconnect';
import type { AiConnect, ToolSource } from '@tensorpass/aiconnect';
import { PUBLIC_MCP, SHOP_MCP } from './chatPolicy.ts';

type Open = (address: string) => Promise<ToolSource>;
const openMcp: Open = async (address) => new (await import('@tensorpass/aiconnect/mcp')).McpToolSource(address);

// Free answers go to free models whose providers may train on them, so they reach the two public tools and nothing of
// a customer's. Orders and repairs open once the rider's own AI account answers. The account is read at each question
// and each call, because it can connect or leave while the chat is open.
export function shopTools(client: Pick<AiConnect, 'state'>, open: Open = openMcp): ToolSource {
  const sources = new Map<string, Promise<ToolSource>>();
  const source = () => {
    const address = client.state.status === 'connected' ? SHOP_MCP : PUBLIC_MCP;
    const opened = sources.get(address) ?? open(address);
    sources.set(address, opened);
    // A failed load is forgotten, so the next question tries again.
    opened.catch(() => sources.delete(address));
    return opened;
  };
  return {
    async listTools(options) {
      try { return await (await source()).listTools(options); } catch (error) {
        // The code the chat words for the visitor.
        throw new WalletRequestError(`The shop's tools failed: ${error instanceof Error ? error.message : String(error)}`, 502, undefined, 'site_tools_failed');
      }
    },
    callTool: async (name, args, options) => (await source()).callTool(name, args, options),
  };
}

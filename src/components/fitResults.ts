export interface Checked { sku: string; name: string; priceCents: number; inStock: boolean; verdict: 'fits' | 'does_not_fit' | 'unknown' }

// The last verdict on each part of the turn. A result that is no fit check gives no card.
export function checkedParts(tools: { call: { name: string }; result: string | null }[]): Checked[] {
  const found = new Map<string, Checked>();
  for (const { call, result } of tools) {
    if (call.name !== 'check_fit' || !result) continue;
    try {
      const { part, verdict } = JSON.parse(result) as { part?: Checked; verdict?: string };
      if (part && typeof part.sku === 'string' && typeof part.priceCents === 'number'
        && (verdict === 'fits' || verdict === 'does_not_fit' || verdict === 'unknown')) {
        found.set(part.sku, { ...part, verdict });
      }
    } catch { /* A refusal is plain text, which the answer already words. */ }
  }
  return [...found.values()];
}

// The one road to an order, for the assistant and for the shop's own button: a token the customer's passkey earned for
// this exact order, spent once. Both groups of the measurement are counted here, in the same way.
import { createHash } from 'node:crypto';
import { verifyApprovalToken } from '@tensorpass/aiconnect/approval-token';
import type { Database } from '../db/database.ts';
import { tokenStore } from '../db/tokenStore.ts';
import { record } from './measurement.ts';
import { placeOrder } from './orders.ts';
import type { Order } from './orders.ts';

export interface Buyer { db: Database; customerId: string; visitorId: string | null; approvalKey: Buffer }

export async function confirmedOrder(buyer: Buyer, args: { sku: string; quantity: number }, token: string): Promise<Order> {
  const { db, customerId, visitorId, approvalKey } = buyer;
  await verifyApprovalToken(token, { toolName: 'place_order', arguments: args, visitorId: customerId },
    { key: approvalKey, store: tokenStore(db) });
  const requestKey = createHash('sha256').update(token).digest('hex');
  const order = await placeOrder(db, { customerId, requestKey, ...args });
  if (visitorId) await record(db, visitorId, 'order_placed', order.id);
  return order;
}

// A refund waits for a member of staff. The customer asks, another person decides, and the refund runs in the same
// transaction as the decision, so an approved request is a refunded order and nothing in between.
import type { Database } from '../db/database.ts';

export type RefundRefusal = 'no_such_order' | 'already_requested' | 'not_waiting' | 'own_request';
export class RefundError extends Error {
  readonly reason: RefundRefusal;
  constructor(reason: RefundRefusal) { super(reason); this.reason = reason; }
}
const MAX_WAIT_MS = 24 * 60 * 60 * 1000;

export async function requestRefund(db: Database, customerId: string, orderId: string, reason: string,
  askedExpiry: number): Promise<{ id: string; expiresAt: number }> {
  const expiresAt = Math.min(Number.isFinite(askedExpiry) ? askedExpiry : 0, Date.now() + MAX_WAIT_MS);
  return db.transaction(async (tx) => {
    const order = (await tx.query<{ status: string }>(
      'select status from orders where id = $1 and customer_id = $2 for update', [orderId, customerId])).rows[0];
    if (!order || order.status !== 'placed') throw new RefundError('no_such_order');
    // A request nobody answered in time makes room for a new one.
    await tx.query(`update refund_requests set status = 'refused', decided_by = 'expired', decided_at = now()
      where order_id = $1 and status = 'waiting' and expires_at <= now()`, [orderId]);
    const made = (await tx.query<{ id: string }>(
      `insert into refund_requests (order_id, customer_id, reason, expires_at) values ($1, $2, $3, $4)
       on conflict do nothing returning id`,
      [orderId, customerId, reason, new Date(expiresAt).toISOString()])).rows[0];
    if (!made) throw new RefundError('already_requested');
    return { id: made.id, expiresAt };
  });
}

export async function decideRefund(db: Database, id: string, decision: 'approved' | 'refused', staffId: string):
Promise<void> {
  await db.transaction(async (tx) => {
    const request = (await tx.query<{ order_id: string; customer_id: string }>(
      `select order_id, customer_id from refund_requests
       where id = $1 and status = 'waiting' and expires_at > now() for update`, [id])).rows[0];
    if (!request) throw new RefundError('not_waiting');
    if (staffId === request.customer_id || staffId === `staff:${request.customer_id}`) throw new RefundError('own_request');
    if (decision === 'approved') {
      const done = await tx.query<{ sku: string; quantity: number }>(
        `update orders set status = 'refunded' where id = $1 and status = 'placed' returning sku, quantity`,
        [request.order_id]);
      if (!done.rows[0]) throw new RefundError('no_such_order');
    }
    await tx.query('update refund_requests set status = $2, decided_by = $3, decided_at = now() where id = $1',
      [id, decision, staffId]);
  });
}

export async function withdrawRefund(db: Database, id: string, customerId: string): Promise<void> {
  const { rows } = await db.query(`update refund_requests set status = 'withdrawn', decided_at = now()
    where id = $1 and customer_id = $2 and status = 'waiting' returning id`, [id, customerId]);
  if (rows.length === 0) throw new RefundError('not_waiting');
}

export type RefundState = 'waiting' | 'approved' | 'refused' | 'withdrawn' | 'expired';
export async function refundState(db: Database, id: string, customerId: string): Promise<RefundState> {
  const row = (await db.query<{ state: RefundState }>(
    `select case when decided_by = 'expired' or (status = 'waiting' and expires_at <= now()) then 'expired'
       else status end as state from refund_requests where id = $1 and customer_id = $2`, [id, customerId])).rows[0];
  if (!row) throw new RefundError('not_waiting');
  return row.state;
}

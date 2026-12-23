import type { Database } from '../db/database.ts';

export type OrderRefusal = 'unknown_part' | 'out_of_stock' | 'bad_quantity' | 'key_reused' | 'too_many_attempts';
export class OrderError extends Error {
  readonly reason: OrderRefusal;
  constructor(reason: OrderRefusal) { super(reason); this.reason = reason; }
}

export interface Order { id: string; sku: string; quantity: number; total_cents: number; status: string }
export interface OrderRequest { customerId: string; requestKey: string; sku: string; quantity: number }

const MAX_FAILURES = 10;
const COLUMNS = 'id, sku, quantity, total_cents, status';

async function place(db: Database, request: OrderRequest): Promise<Order> {
  return db.transaction(async (tx) => {
    // The lock makes two requests with one key take turns, so the second finds the first one's order.
    await tx.query('select pg_advisory_xact_lock(hashtextextended($1, 0))',
      [JSON.stringify([request.customerId, request.requestKey])]);
    const earlier = (await tx.query<Order>(
      `select ${COLUMNS} from orders where customer_id = $1 and request_key = $2`,
      [request.customerId, request.requestKey])).rows[0];
    if (earlier) {
      if (earlier.sku !== request.sku || earlier.quantity !== request.quantity) throw new OrderError('key_reused');
      return earlier;
    }
    // The price comes from the shop's own row, never from the request.
    const part = (await tx.query<{ price_cents: number }>(
      'update parts set stock = stock - $2 where sku = $1 and stock >= $2 returning price_cents',
      [request.sku, request.quantity])).rows[0];
    if (!part) {
      const known = (await tx.query('select 1 from parts where sku = $1', [request.sku])).rows.length > 0;
      throw new OrderError(known ? 'out_of_stock' : 'unknown_part');
    }
    return (await tx.query<Order>(
      `insert into orders (customer_id, request_key, sku, quantity, total_cents) values ($1, $2, $3, $4, $5)
       returning ${COLUMNS}`,
      [request.customerId, request.requestKey, request.sku, request.quantity,
        part.price_cents * request.quantity])).rows[0]!;
  });
}

export async function placeOrder(db: Database, request: OrderRequest): Promise<Order> {
  const recent = (await db.query<{ count: number }>(
    `select count(*)::int as count from attempts
     where customer_id = $1 and action = 'place_order' and created_at > now() - interval '10 minutes'`,
    [request.customerId])).rows[0]!;
  if (recent.count >= MAX_FAILURES) throw new OrderError('too_many_attempts');
  try {
    if (!Number.isInteger(request.quantity) || request.quantity < 1 || request.quantity > 10) {
      throw new OrderError('bad_quantity');
    }
    return await place(db, request);
  } catch (error) {
    if (error instanceof OrderError) {
      // Written after the order's transaction ended, so its rollback cannot undo the count.
      await db.query('insert into attempts (customer_id, action, reason) values ($1, $2, $3)',
        [request.customerId, 'place_order', error.reason]);
    }
    throw error;
  }
}

export async function ordersOf(db: Database, customerId: string): Promise<Order[]> {
  return (await db.query<Order>(
    `select ${COLUMNS} from orders where customer_id = $1 order by created_at desc limit 25`, [customerId])).rows;
}

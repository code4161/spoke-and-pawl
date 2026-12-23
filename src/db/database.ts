// The one way the shop reaches Postgres. Production uses a pool, tests and local work use PGlite, which is Postgres
// built to run inside Node. Both offer a query and a transaction, so the domain code is the same on each.

export interface Queryable { query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> }
export interface Database extends Queryable { transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> }

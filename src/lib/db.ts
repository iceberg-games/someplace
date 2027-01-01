import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
  dbReady?: Promise<void>;
};

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ready();
  return query<T>(text, params);
}

/** Query without waiting for seed. Used only while the database is starting. */
export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    cache.dbPool ??= makePool();
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (process.env.NODE_ENV === "production" && !building) {
    // Without a real database, production would fall back to an in-memory copy that is wiped on every restart.
    throw new Error("DATABASE_URL is not set. Point it at a Postgres database (see DEPLOY.md).");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function ready(): Promise<void> {
  cache.dbReady ??= boot().catch((error: unknown) => {
    cache.dbReady = undefined;
    throw error;
  });
  await cache.dbReady;
}

async function boot(): Promise<void> {
  if (databaseUrl === "") {
    cache.dbLocal ??= startLocal();
    await cache.dbLocal;
  } else {
    await migratePostgres();
  }
  const { seedIfEmpty } = await import("./seed");
  await seedIfEmpty();
}

/**
 * Hosted Postgres providers (Neon, Supabase, Render) require TLS. Enable it explicitly
 * for remote hosts; local databases (localhost / 127.0.0.1) stay unencrypted.
 */
function makePool(): pg.Pool {
  return new pg.Pool({ connectionString: cleanDatabaseUrl(databaseUrl), max: 5, ssl: sslOption(databaseUrl) });
}

export function cleanDatabaseUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("sslmode");
    return parsed.toString();
  } catch {
    return url;
  }
}

export function sslOption(url: string): { rejectUnauthorized: boolean } | undefined {
  let remote = false;
  try {
    const host = new URL(url).hostname;
    remote = !(host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "");
  } catch {
    remote = false;
  }
  const sslDisabled = /sslmode=disable/.test(url) || process.env.DATABASE_SSL === "disable";
  if (!remote || sslDisabled) return undefined;
  return { rejectUnauthorized: process.env.DATABASE_SSL_VERIFY === "true" };
}

// The old migration code could leave a session lock on an idle PgBouncer connection.
// Only recover connections that are idle outside a transaction and have stayed idle.
async function recoverLeakedLock(client: pg.Client): Promise<void> {
  await client.query("select pg_stat_clear_snapshot()");
  await client.query(`
    select pg_terminate_backend(a.pid)
    from pg_locks l join pg_stat_activity a on a.pid = l.pid
    where l.locktype = 'advisory' and l.granted and l.classid = 0
      and l.objid = 7272741 and l.objsubid = 1
      and l.database = (select oid from pg_database where datname = current_database())
      and a.pid <> pg_backend_pid()
      and a.application_name = 'pgbouncer'
      and a.state = 'idle' and a.xact_start is null
      and a.state_change < clock_timestamp() - interval '10 seconds'
      and a.usename = current_user
  `);
}
export function migrationDatabaseUrl(url: string): string {
  const explicit = process.env.DATABASE_URL_UNPOOLED?.trim();
  const target = explicit || url;
  try {
    const parsed = new URL(target);
    if (parsed.hostname.endsWith(".neon.tech")) {
      parsed.hostname = parsed.hostname.replace(/-pooler(?=\.)/, "");
    }
    return parsed.toString();
  } catch {
    return target;
  }
}

async function migratePostgres(): Promise<void> {
  const target = migrationDatabaseUrl(databaseUrl);
  const client = new pg.Client({
    connectionString: cleanDatabaseUrl(target),
    ssl: sslOption(target),
    connectionTimeoutMillis: 15000,
  });
  let inTransaction = false;
  try {
    await client.connect();
    const files = (await readdir("migrations").catch(() => [])).filter((file) => file.endsWith(".sql")).sort();
    // Normal startups do not need to take any migration lock.
    const exists = await client.query<{ present: boolean }>("select to_regclass('schema_migrations') is not null as present");
    if (exists.rows[0]?.present) {
      const done = new Set((await client.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name));
      if (files.every((file) => done.has(file))) return;
    }

    await client.query("begin");
    inTransaction = true;
    await client.query("set local lock_timeout = '15s'");
    const started = Date.now();
    for (let attempt = 0; ; attempt++) {
      const result = await client.query<{ locked: boolean }>("select pg_try_advisory_xact_lock(7272741) as locked");
      if (result.rows[0]?.locked) break;
      if (Date.now() - started >= 45000) throw new Error("Timed out waiting for the database migration lock.");
      if (attempt >= 2 && attempt % 3 === 2) {
        await client.query("savepoint recover_lock");
        try {
          await recoverLeakedLock(client);
          await client.query("release savepoint recover_lock");
        } catch {
          await client.query("rollback to savepoint recover_lock");
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set((await client.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name));
    for (const file of files.filter((name) => !done.has(name))) {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
    }
    await client.query("commit");
    inTransaction = false;
  } finally {
    try {
      if (inTransaction) await client.query("rollback").catch(() => undefined);
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

export function asBuffer(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === "string") return Buffer.from(value, "binary");
  throw new Error("Unexpected binary value");
}

import { readdir, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

let target = process.env.DATABASE_URL_UNPOOLED?.trim() || url;
try {
  const parsed = new URL(target);
  // Neon direct endpoints use the same hostname without the -pooler suffix.
  if (parsed.hostname.endsWith(".neon.tech")) {
    parsed.hostname = parsed.hostname.replace(/-pooler(?=\.)/, "");
  }
  target = parsed.toString();
} catch {}

let remote = false;
try {
  const host = new URL(target).hostname;
  remote = !(host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "");
} catch {}
const sslDisabled = /sslmode=disable/.test(target) || process.env.DATABASE_SSL === "disable";
let clean = target;
try {
  const parsed = new URL(target);
  parsed.searchParams.delete("sslmode");
  clean = parsed.toString();
} catch {}

// The old migration code could leave a session lock on an idle PgBouncer connection.
// Only recover connections that are idle outside a transaction and have stayed idle.
async function recoverLeakedLock(client) {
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
const LOCK_ID = 7272741;
const client = new pg.Client({
  connectionString: clean,
  ssl: remote && !sslDisabled ? { rejectUnauthorized: process.env.DATABASE_SSL_VERIFY === "true" } : undefined,
  connectionTimeoutMillis: 15000,
});

await client.connect();
let inTransaction = false;
try {
  await client.query("begin");
  inTransaction = true;
  await client.query("set local lock_timeout = '15s'");

  // A transaction-level lock is released automatically even through PgBouncer.
  const deadline = Date.now() + 45000;
  for (let attempt = 0; ; attempt++) {
    const result = await client.query("select pg_try_advisory_xact_lock($1) as locked", [LOCK_ID]);
    if (result.rows[0]?.locked) break;
    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for the database migration lock.");
    }
    if (attempt >= 2 && attempt % 3 === 2) {
      await client.query("savepoint recover_lock");
      try {
        await recoverLeakedLock(client);
        await client.query("release savepoint recover_lock");
      } catch {
        await client.query("rollback to savepoint recover_lock");
      }
    }
    await delay(1000);
  }

  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
  const applied = [];
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query(await readFile("migrations/" + file, "utf8"));
    await client.query("insert into schema_migrations (name) values ($1)", [file]);
    applied.push(file);
  }
  await client.query("commit");
  inTransaction = false;
  for (const file of applied) console.log("migrate: applied " + file);
} finally {
  try {
    if (inTransaction) {
      await client.query("rollback").catch(() => undefined);
    }
    // Closing this dedicated direct connection releases any remaining locks.
  } finally {
    await client.end().catch(() => undefined);
  }
}

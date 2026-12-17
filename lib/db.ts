import "server-only";
import postgres from "postgres";
import { waitUntil } from "@vercel/functions";

// App traffic uses the pooler (DATABASE_URL); migrations use DIRECT_URL.
// The pooler is in session mode (port 5432) and only allows 15 clients in total, so each
// function instance keeps a few: 10 filled the pool and the next request died, and 1 made
// every Promise.all run one query at a time.
// Do not move to the transaction port (6543): its pooler hangs on postgres.js pipelining,
// and max_pipeline: 0 avoids the hang but makes every sql.begin fail (UNSAFE_TRANSACTION).
// prepare:false is required on the Supabase pooler.
const url = process.env.DATABASE_URL;

if (!url) {
  throw new Error("Missing DATABASE_URL env var");
}

/** Seconds a connection stays open after its last query. */
const IDLE_SECONDS = 5;

declare global {
  // eslint-disable-next-line no-var
  var __opero_sql: ReturnType<typeof postgres> | undefined;
}

// Vercel freezes an instance as soon as its response is sent, and a frozen instance runs no
// timers: idle_timeout never fires and its connections stay open, holding pooler slots until
// Vercel recycles the instance. After a deploy and some browsing those held all 15 slots
// (EMAXCONNSESSION) and every page failed. So each query keeps the instance awake until
// its connections have gone idle and closed, as @vercel/functions attachDatabasePool does
// (which needs postgres.js v4). Outside Vercel waitUntil does nothing.
let closeBy = 0;
let awake: Promise<void> | null = null;

function stayAwakeUntilIdle() {
  closeBy = Date.now() + (IDLE_SECONDS + 2) * 1000;
  if (!awake) {
    awake = (async () => {
      while (Date.now() < closeBy) {
        await new Promise((resolve) => setTimeout(resolve, Math.max(50, closeBy - Date.now())));
      }
      awake = null;
    })();
  }
  try {
    waitUntil(awake);
  } catch {
    // No request context (build, scripts): nothing to keep alive.
  }
}

function create() {
  const raw = postgres(url!, {
    prepare: false,
    max: 3,
    idle_timeout: IDLE_SECONDS,
    connect_timeout: 15,
  });
  // Every way in: tagged queries (sql`...`), sql.begin, sql.unsafe, sql.file.
  const queryMethods = new Set(["begin", "unsafe", "file"]);
  return new Proxy(raw, {
    apply(target, thisArg, args) {
      // sql`...` is a query; sql(object) / sql(name) are helpers and send nothing.
      if (Array.isArray(args[0]) && "raw" in (args[0] as object)) stayAwakeUntilIdle();
      return Reflect.apply(target, thisArg, args);
    },
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof prop === "string" && queryMethods.has(prop) && typeof value === "function") {
        return (...args: unknown[]) => {
          stayAwakeUntilIdle();
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      return value;
    },
  });
}

export const sql = globalThis.__opero_sql ?? (globalThis.__opero_sql = create());

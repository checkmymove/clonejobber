import "server-only";
import postgres from "postgres";

// App traffic uses the pooler (DATABASE_URL); migrations use DIRECT_URL.
// The pooler is in session mode (port 5432) and only allows 15 clients in total, so each
// function instance keeps a few: 10 filled the pool and the next request died, and 1 made
// every Promise.all run one query at a time. idle_timeout closes a connection 5 s after its
// last query: an instance Vercel freezes between requests keeps its open connections, and
// with 20 s the frozen ones held the pool's 15 slots after a deploy (EMAXCONNSESSION).
// Do not move to the transaction port (6543): its pooler hangs on postgres.js pipelining,
// and max_pipeline: 0 avoids the hang but makes every sql.begin fail (UNSAFE_TRANSACTION).
// prepare:false is required on the Supabase pooler.
const url = process.env.DATABASE_URL;

if (!url) {
  throw new Error("Missing DATABASE_URL env var");
}

declare global {
  // eslint-disable-next-line no-var
  var __opero_sql: ReturnType<typeof postgres> | undefined;
}

export const sql =
  globalThis.__opero_sql ??
  (globalThis.__opero_sql = postgres(url, {
    prepare: false,
    max: 3,
    idle_timeout: 5,
    connect_timeout: 15,
  }));

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";

type Param = string | number;
type Database = {
  query: <T>(statement: string, params?: Param[]) => Promise<T[]>;
  close: () => Promise<void>;
};

async function openDatabase(): Promise<Database> {
  if (process.env.DATABASE_URL) {
    // Supabase's transaction pooler requires prepared statements to be disabled.
    const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 5 });
    return {
      query: async <T>(statement: string, params: Param[] = []) =>
        Array.from(await sql.unsafe(statement, params)) as T[],
      close: () => sql.end(),
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.RENEWALGUARD_DATA_DIR || join(process.cwd(), ".renewalguard"));
  const existing = await db.query(
    "select 1 from information_schema.tables where table_schema='public' and table_name='subscriptions'",
  );
  if (!existing.rows.length) {
    const source = (path: string) => readFile(join(process.cwd(), "supabase", path), "utf8");
    await db.transaction(async (tx) => {
      await tx.exec(await source("migrations/001_renewalguard.sql"));
      await tx.exec(await source("seed.sql"));
    });
  }
  return {
    query: async <T>(statement: string, params: Param[] = []) =>
      (await db.query<T>(statement, params)).rows,
    close: () => db.close(),
  };
}

// Share the handle across development hot reloads. PGlite is single-process.
const server = globalThis as typeof globalThis & { renewalGuardDb?: Promise<Database> };

export async function query<T>(statement: string, params?: Param[]) {
  const db = await (server.renewalGuardDb ??= openDatabase());
  return db.query<T>(statement, params);
}

export async function closeDatabase() {
  const db = await server.renewalGuardDb;
  await db?.close();
  delete server.renewalGuardDb;
}

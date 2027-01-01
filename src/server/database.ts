import { readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";
import { supabaseRootCA } from "./supabase-ca";

type Param = string | number | boolean;
type Database = {
  query: <T>(statement: string, params?: Param[]) => Promise<T[]>;
  close: () => Promise<void>;
};

async function openDatabase(): Promise<Database> {
  const url = process.env.DATABASE_URL?.trim();
  if (url !== undefined) {
    if (!URL.canParse(url) || !/^postgres(ql)?:\/\//i.test(url) || !new URL(url).hostname) {
      throw new Error("A valid PostgreSQL DATABASE_URL is required.");
    }
    const host = new URL(url).hostname;
    const pooler = host.endsWith(".pooler.supabase.com");
    // Bundle the public CA so Supabase works without a machine-specific path.
    const caFile = process.env.NODE_EXTRA_CA_CERTS;
    const ca = pooler || host.endsWith(".supabase.co")
      ? supabaseRootCA
      : caFile && (await readFile(caFile, "utf8"));
    const sql = postgres(url, {
      // The shared transaction pooler cannot prepare or pipeline statements.
      prepare: false,
      ...(pooler && { max_pipeline: 0 }),
      max: 3,
      idle_timeout: 15,
      connect_timeout: 10,
      ...(ca && { ssl: { ca, rejectUnauthorized: true } }),
    });
    return {
      query: async <T>(statement: string, params: Param[] = []) =>
        Array.from(await sql.unsafe(statement, params)) as T[],
      close: () => sql.end(),
    };
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Production requires DATABASE_URL.");
  }
  // Embedded storage is opt-in for local development and isolated tests.
  const dataDir = process.env.RENEWALGUARD_DATA_DIR?.trim();
  if (!dataDir) throw new Error("DATABASE_URL is required. No local database was selected.");
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(dataDir);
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

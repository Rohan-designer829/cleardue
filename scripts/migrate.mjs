import postgres from "postgres";
import { readFileSync, existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.MIGRATION_URL || process.env.DATABASE_URL;
if (!url) throw Error("Missing database connection");
const sql = postgres(url, { max: 1, prepare: false });
try {
  await sql.begin(async (t) => {
    await t`select pg_advisory_xact_lock(7511286)`;
    if (
      (await t`select to_regclass('cleardue.accounts') as exists`)[0].exists
    ) {
      console.log("001 already applied");
      return;
    }
    await t
      .unsafe(readFileSync("supabase/migrations/001_ledger.sql", "utf8"))
      .simple();
    console.log("Applied 001_ledger");
  });
} finally {
  await sql.end();
}

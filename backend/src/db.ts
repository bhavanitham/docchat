import pg from "pg";
import { readFileSync } from "node:fs";

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export async function migrate() {
  // retry: the DB container may still be starting
  for (let i = 0; i < 20; i++) {
    try {
      await pool.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
      return;
    } catch (e) {
      if (i === 19) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

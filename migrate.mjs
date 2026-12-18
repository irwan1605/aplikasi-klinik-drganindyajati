import fs from "node:fs";
import { connect, migrate, mysqlStore } from "./lib/mysql.mjs";
import assert from "node:assert/strict";
process.loadEnvFile();
const pool = await connect(process.env.MYSQL_URL);
try {
  const source = JSON.parse(fs.readFileSync(".local/demo.json", "utf8"));
  const [[{ total }]] = await pool.query(
    "SELECT COUNT(*) AS total FROM clinic_version",
  );
  if (total) throw Error("Database sudah berisi data. Migrasi dibatalkan.");
  await migrate(pool, source);
  const saved = await mysqlStore(pool).read();
  assert.deepEqual(saved, source);
  console.log(
    "Migrasi terverifikasi",
    Object.fromEntries(Object.entries(saved.db).map(([k, v]) => [k, v.length])),
  );
} finally {
  await pool.end();
}

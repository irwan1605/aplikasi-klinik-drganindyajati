import fs from "node:fs";
import { connect, mysqlStore, migrate } from "../lib/mysql.mjs";
import { bootstrap } from "../lib/auth.mjs";
import { seed } from "../lib/clinic.mjs";

// Run locally with a separate configuration for a new, empty database.
const url = process.env.ONLINE_MYSQL_URL;
if (
  !url ||
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname) ||
  !new URL(url).pathname.slice(1)
)
  throw Error("Isi ONLINE_MYSQL_URL untuk database online baru.");
delete process.env.CLINIC_LOCAL_MYSQL;
delete process.env.MYSQL_CA;
const pool = await connect(url);
try {
  const [tables] = await pool.query("SHOW TABLES");
  if (tables.length)
    throw Error("Database harus kosong. Tidak ada tabel yang diubah.");
  for (const file of [
    "schema.sql",
    "db/inventory.sql",
    "db/masters.sql",
    "db/service-fees.sql",
    "db/whatsapp.sql",
    "db/odontogram-history.sql",
  ]) {
    for (const sql of fs.readFileSync(file, "utf8").split(";")) {
      if (/^CREATE TABLE /i.test(sql.trim())) await pool.query(sql);
    }
  }
  await migrate(pool, { rev: 0, db: { ...seed(false), accounts: [] } });
  await bootstrap(mysqlStore(pool));
  console.log(
    "Database siap. Simpan kredensial baru dari .local/akses-superadmin*.txt secara pribadi.",
  );
} finally {
  await pool.end();
}

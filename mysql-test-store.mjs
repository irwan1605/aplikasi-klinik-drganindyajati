import mysql from "mysql2/promise";
import fs from "node:fs";
import { mysqlStore, migrate } from "./lib/mysql.mjs";
export async function temporaryStore(t, snapshot) {
  const c = await mysql.createConnection({
    host: "127.0.0.1",
    port: 3307,
    ssl: {
      ca: fs.readFileSync(".local/mysql/ca.pem"),
      rejectUnauthorized: true,
      verifyIdentity: false,
    },
    user: "root",
    password: JSON.parse(fs.readFileSync(".local/mysql-admin.json")).root,
    database: "klinik",
  });
  t.after(() => c.end());
  for (const name of [
    "clinic_version",
    "accounts",
    "patients",
    "visits",
    "clinic_events",
    "sessions",
    "clinic_doctors",
    "clinic_procedures",
    "clinic_services",
    "clinic_invoice_sends",
    "medicines",
    "medicine_batches",
    "stock_moves",
  ]) {
    await c.query("CREATE TEMPORARY TABLE test_" + name + " LIKE " + name);
  }
  const isolated = (sql) =>
    sql.replace(
      /\b(clinic_version|accounts|patients|visits|clinic_events|sessions|clinic_doctors|clinic_procedures|clinic_services|clinic_invoice_sends|medicines|medicine_batches|stock_moves)\b/g,
      "test_$1",
    );
  const adapter = {
    getConnection() {
      return this;
    },
    release() {},
    query: (sql, args) =>
      c.query(
        isolated(sql)
          .replaceAll("odontogram_history", "test_odontogram_history")
          .replace(
            "CREATE TABLE IF NOT EXISTS test_odontogram_history",
            "CREATE TEMPORARY TABLE IF NOT EXISTS test_odontogram_history",
          ),
        args,
      ),
    execute: (sql, args) =>
      c.execute(
        isolated(sql).replaceAll(
          "odontogram_history",
          "test_odontogram_history",
        ),
        args,
      ),
    beginTransaction: () => c.beginTransaction(),
    commit: () => c.commit(),
    rollback: () => c.rollback(),
  };
  await migrate(adapter, { ...snapshot, db: { ...snapshot.db, accounts: [] } });
  return mysqlStore(adapter);
}

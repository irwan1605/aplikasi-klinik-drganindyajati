import fs from "node:fs";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import mysql from "mysql2/promise";
import { ensureLocal } from "./lib/local-mysql.mjs";
const dir = ".local/mysql/",
  ca = dir + "ca.pem";
const credentials = ".local/mysql-admin.json";
const random = () => randomBytes(32).toString("hex") + "Ab1!";
await ensureLocal();
if (!fs.existsSync(".local/mysql-ready")) {
  const temporary = fs
    .readFileSync(dir + "init.err", "utf8")
    .match(/temporary password is generated for root@localhost: (.+)/)?.[1];
  if (!temporary) throw Error("Kata sandi awal instance baru tidak tersedia");
  const { root, app } = fs.existsSync(credentials)
    ? JSON.parse(fs.readFileSync(credentials))
    : { root: random(), app: random() };
  if (!fs.existsSync(credentials))
    fs.writeFileSync(credentials, JSON.stringify({ root, app }), {
      flag: "wx",
      mode: 0o600,
    });
  const r = spawnSync(
    "C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe",
    [
      "--no-defaults",
      "--connect-expired-password",
      "--ssl-mode=VERIFY_CA",
      "--ssl-ca=" + ca,
      "--host=127.0.0.1",
      "--port=3307",
      "--user=root",
    ],
    {
      input: "ALTER USER CURRENT_USER() IDENTIFIED BY '" + root + "';",
      env: { ...process.env, MYSQL_PWD: temporary },
      encoding: "utf8",
    },
  );
  if (r.status !== 0)
    throw Error("Inisialisasi gagal " + r.stderr.slice(0, 65));
  fs.writeFileSync(".local/mysql-ready", "ok");
}
const { root, app } = JSON.parse(fs.readFileSync(credentials));
const tls = {
  ca: fs.readFileSync(ca),
  rejectUnauthorized: true,
  verifyIdentity: false,
};
const c = await mysql.createConnection({
  host: "127.0.0.1",
  port: 3307,
  user: "root",
  password: root,
  ssl: tls,
});
try {
  for (const sql of [
    "schema.sql",
    "db/inventory.sql",
    "db/masters.sql",
    "db/service-fees.sql",
    "db/whatsapp.sql",
    "db/odontogram-history.sql",
  ].flatMap((file) => fs.readFileSync(file, "utf8").split(";")))
    if (sql.trim()) await c.query(sql);
  await c.query(
    "CREATE USER IF NOT EXISTS 'klinik'@'localhost' IDENTIFIED BY ? REQUIRE SSL",
    [app],
  );
  await c.query(
    "GRANT SELECT, INSERT, UPDATE ON klinik.* TO 'klinik'@'localhost'",
  );
  for (const table of [
    "sessions",
    "accounts",
    "patients",
    "visits",
    "odontogram_history",
    "clinic_services",
    "clinic_invoice_sends",
  ])
    await c.query(
      "GRANT DELETE ON klinik." + table + " TO 'klinik'@'localhost'",
    );
} finally {
  await c.end();
}
const url =
  "mysql://klinik:" + encodeURIComponent(app) + "@127.0.0.1:3307/klinik";
const db = await mysql.createConnection({ uri: url, ssl: tls });
console.log((await db.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'"))[0]);
await db.end();
const env = fs.readFileSync(".env", "utf8");
if (!fs.existsSync(".local/env-before-mysql"))
  fs.copyFileSync(".env", ".local/env-before-mysql");
fs.writeFileSync(
  ".env",
  env.replace(/^(MYSQL_URL|MYSQL_CA|CLINIC_LOCAL_MYSQL)=.*$/gm, "").trim() +
    "\nMYSQL_URL=" +
    url +
    "\nMYSQL_CA=" +
    ca +
    "\nCLINIC_LOCAL_MYSQL=1\n",
);

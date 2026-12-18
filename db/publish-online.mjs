import { spawnSync } from "node:child_process";
import { connect, mysqlStore } from "../lib/mysql.mjs";
async function setup() {
  const url = new URL(process.env.ONLINE_MYSQL_URL);
  if (
    url.protocol !== "mysql:" ||
    !url.password ||
    !url.username ||
    url.pathname.length < 2 ||
    url.hash ||
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  )
    throw Error();
  url.search = "";
  process.env.ONLINE_MYSQL_URL = url.href;
  delete process.env.CLINIC_LOCAL_MYSQL;
  delete process.env.MYSQL_CA;
  const pool = await connect(url.href);
  try {
    const [tables] = await pool.query("SHOW TABLES");
    if (!tables.length) await import("./init-online.mjs");
    const store = mysqlStore(pool);
    const snapshot = await store.read();
    if (!Number.isInteger(snapshot.rev) || !(await store.adminCount()))
      throw Error();
  } finally {
    await pool.end();
  }
  const env = { ...process.env };
  delete env.ONLINE_MYSQL_URL;
  delete env.MYSQL_CA_PEM;
  for (const [key, input] of [
    ["MYSQL_URL", url.href],
    ["MYSQL_CA_PEM", process.env.MYSQL_CA_PEM],
  ]) {
    if (!input) continue;
    const p = spawnSync(
      process.execPath,
      [
        process.argv[2],
        "env",
        "add",
        key,
        "production",
        "--sensitive",
        "--force",
        "--scope",
        "irwans-projects-3b609aa7",
      ],
      { cwd: ".local/web-release", input, env, windowsHide: true },
    );
    if (p.status !== 0) {
      console.error("Vercel gagal menyimpan", key);
      process.exitCode = 1;
      return;
    }
  }
}
setup().catch((e) => {
  console.error("Periksa URL, TLS, hak akses dan skema MySQL.", e.code || "");
  process.exitCode = 1;
});

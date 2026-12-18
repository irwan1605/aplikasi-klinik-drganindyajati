import express from "express";
import { api } from "../../lib/auth.mjs";
import { connect, mysqlStore } from "../../lib/mysql.mjs";

export const config = { api: { bodyParser: false, externalResolver: true } };
let ready;
async function createApp() {
  const url = process.env.MYSQL_URL;
  if (
    !url ||
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
  )
    throw Error("Database belum tersedia");
  const pool = await connect(url);
  const store = mysqlStore(pool);
  try {
    if (!(await store.adminCount())) throw Error("Admin belum diinisialisasi");
  } catch (error) {
    await pool.end();
    throw error;
  }
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use("/api", api(store, null, false, true));
  return app;
}
export default async function handler(req, res) {
  try {
    ready ??= createApp();
    const app = await ready;
    app(req, res);
  } catch {
    ready = undefined;
    res.setHeader("Cache-Control", "no-store");
    res.status(503).json({ offline: true });
  }
}

import { pushService } from "../../lib/push.mjs";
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
    if (!(await store.adminCount()))
      throw Object.assign(Error("Admin belum diinisialisasi"), {
        code: "NO_ADMIN",
      });
  } catch (error) {
    await pool.end();
    throw error;
  }
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use("/api", api(store, null, false, true, pushService(pool)));
  return app;
}
export default async function handler(req, res) {
  try {
    ready ??= createApp();
    const app = await ready;
    app(req, res);
  } catch (error) {
    ready = undefined;
    const code = error?.code || "CONFIG";
    console.error("Clinic initialization", code);
    const reason =
      {
        ER_USER_LIMIT_REACHED: "capacity",
        ER_TOO_MANY_USER_CONNECTIONS: "capacity",
        ER_ACCESS_DENIED_ERROR: "authentication",
        ENOTFOUND: "dns",
        ETIMEDOUT: "timeout",
        ECONNRESET: "connection",
        ECONNREFUSED: "connection",
        NO_ADMIN: "setup",
        CONFIG: "setup",
        CERT_HAS_EXPIRED: "certificate",
        HANDSHAKE_SSL_ERROR: "certificate",
      }[code] || "unavailable";
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "GET" && req.url.split("?")[0] === "/api/status")
      return res.status(200).json({ ready: false, reason });
    res.status(503).json({ offline: true });
  }
}

import express from "express";
import next from "next";
import fs from "node:fs";
import { bootstrap, api } from "./lib/auth.mjs";
import { storage } from "./lib/store.mjs";

if (fs.existsSync(".env")) process.loadEnvFile();
const { ADMIN_PASSWORD, PORT = 3001 } = process.env;
const MYSQL_URL = process.argv.includes("--demo")
  ? undefined
  : process.env.MYSQL_URL;
if (!MYSQL_URL && !process.argv.includes("--demo"))
  throw Error("MYSQL_URL belum diatur.");
if (MYSQL_URL && !(ADMIN_PASSWORD?.length >= 12))
  throw Error("Isi ADMIN_PASSWORD minimal 12 karakter");
const store = await storage(MYSQL_URL);
const ui = next({
  dev: process.argv[2] !== "prod",
  hostname: "127.0.0.1",
  port: +PORT,
});
await ui.prepare();
const app = express();
await bootstrap(store, ADMIN_PASSWORD);
app.use("/api", api(store, PORT, !MYSQL_URL));
app.use((req, res) => ui.getRequestHandler()(req, res));
app.listen(PORT, "127.0.0.1", () => console.log("http://127.0.0.1:" + PORT));

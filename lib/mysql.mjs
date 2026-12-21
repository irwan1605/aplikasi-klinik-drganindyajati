import mysql from "mysql2/promise";
import { serviceSQL } from "./service-fees.mjs";
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { ensureLocal } from "./local-mysql.mjs";
import { historySQL, writeHistory } from "./odontogram-store.mjs";
export async function connect(url) {
  if (process.env.CLINIC_LOCAL_MYSQL === "1") await ensureLocal();
  const pool = mysql.createPool({
    uri: url,
    connectionLimit: process.env.VERCEL ? 1 : 5,
    idleTimeout: 15000,
    maxIdle: process.env.VERCEL ? 0 : 1,
    ssl: {
      ca:
        process.env.MYSQL_CA_PEM?.replaceAll("\\n", "\n") ||
        (process.env.MYSQL_CA
          ? fs.readFileSync(process.env.MYSQL_CA)
          : undefined),
      rejectUnauthorized: true,
      verifyIdentity: new URL(url).hostname !== "127.0.0.1",
    },
  });
  try {
    await pool.query("SELECT 1");
  } catch (error) {
    await pool.end();
    throw error;
  }
  return pool;
}
const groups = {
  doctors: "clinic_doctors",
  procedures: "clinic_procedures",
  services: "clinic_services",
  medicines: "medicines",
  batches: "medicine_batches",
  moves: "stock_moves",
  accounts: "accounts",
  patients: "patients",
  visits: "visits",
  log: "clinic_events",
};
const keys = new WeakMap(),
  snapshots = new WeakMap();
async function fetchRows(c, lock = false) {
  const [[{ rev }]] = await c.query(
    "SELECT rev FROM clinic_version WHERE id=1",
  );
  const db = {};
  for (const [key, table] of Object.entries(groups)) {
    const [rows] = await c.query(
      "SELECT id,payload FROM " +
        table +
        " ORDER BY id " +
        (key === "log" ? "DESC" : "ASC") +
        (lock ? " FOR UPDATE" : ""),
    );
    db[key] = rows.map(({ id, payload }) => {
      keys.set(payload, id);
      return payload;
    });
  }
  snapshots.set(db, structuredClone(db));
  return { rev, db };
}
async function writeRows(c, before, db) {
  for (const [key, table] of Object.entries(groups)) {
    const old = new Map(before[key].map((row) => [keys.get(row), row]));
    const values = key === "log" ? [...db[key]].reverse() : db[key];
    let last = before[key].reduce(
      (max, row) => Math.max(max, keys.get(row)),
      0,
    );
    for (const row of values) {
      const id = keys.get(row);
      if (id !== undefined) {
        if (!old.has(id)) throw Error("ID tidak ditemukan");
        if (!isDeepStrictEqual(old.get(id), row))
          await c.execute("UPDATE " + table + " SET payload=? WHERE id=?", [
            JSON.stringify(row),
            id,
          ]);
        old.delete(id);
      } else {
        const next = key === "patients" || key === "visits" ? row.id : ++last;
        await c.execute("INSERT INTO " + table + " (id,payload) VALUES (?,?)", [
          next,
          JSON.stringify(row),
        ]);
      }
    }
    if (old.size > 1 || (key === "log" && old.size))
      throw Error("Penghapusan massal tidak diizinkan");
    for (const id of old.keys())
      await c.execute("DELETE FROM " + table + " WHERE id=?", [id]);
  }
}
export function mysqlStore(pool) {
  let servicesReady;
  function ensureServices() {
    return (servicesReady ??= pool
      .query("SELECT id FROM clinic_services LIMIT 0")
      .catch((e) => {
        if (
          e.code !== "ER_NO_SUCH_TABLE" &&
          e.code !== "ER_TABLEACCESS_DENIED_ERROR"
        )
          throw e;
        return pool.query(serviceSQL);
      })
      .catch((e) => {
        servicesReady = null;
        throw e;
      }));
  }
  let initialized;
  function ensureHistory() {
    return (initialized ??= pool
      .query("SELECT visit_id FROM odontogram_history LIMIT 0")
      .catch(() => pool.query(historySQL))
      .then(() => true)
      .catch((e) => {
        initialized = null;
        throw e;
      }));
  }
  async function transaction(fn) {
    const c = await pool.getConnection();
    try {
      await c.beginTransaction();
      const result = await fn(c);
      await c.commit();
      return result;
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  }
  return {
    ensureHistory,
    async reserveInvoiceSend(key) {
      await pool
        .query("SELECT token FROM clinic_invoice_sends LIMIT 0")
        .catch((e) => {
          if (e.code !== "ER_NO_SUCH_TABLE") throw e;
          return pool.query(
            "CREATE TABLE IF NOT EXISTS clinic_invoice_sends (token CHAR(64) PRIMARY KEY, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
          );
        });
      await pool.execute(
        "DELETE FROM clinic_invoice_sends WHERE token=? AND created < NOW() - INTERVAL 5 MINUTE",
        [key],
      );
      const [result] = await pool.execute(
        "INSERT IGNORE INTO clinic_invoice_sends(token) VALUES(?)",
        [key],
      );
      return result.affectedRows === 1;
    },
    async loadHistory(id, owner) {
      await ensureHistory();
      const [[row]] = await pool.execute(
        "SELECT owner_key,payload FROM odontogram_history WHERE visit_id=? AND owner_key IN (?, 'saved') ORDER BY (owner_key=?) DESC LIMIT 1",
        [id, owner, owner],
      );
      return row && { ...row.payload, draft: row.owner_key !== "saved" };
    },
    async saveDraft(id, owner, data, rev) {
      await ensureHistory();
      return transaction(async (c) => {
        const [[current]] = await c.query(
          "SELECT rev FROM clinic_version WHERE id=1 FOR UPDATE",
        );
        if (current.rev !== rev) return false;
        await writeHistory(c, id, owner, data);
        return true;
      });
    },
    read: async () => {
      await ensureServices();
      return transaction(fetchRows);
    },
    async adminCount() {
      await ensureServices();
      const [[row]] = await pool.query(
        "SELECT COUNT(*) AS total FROM accounts WHERE payload->>'$.role' = 'superadmin'",
      );
      return Number(row.total);
    },
    save: async ({ rev, db, dentalHistory }) => {
      if (dentalHistory) await ensureHistory();
      return transaction(async (c) => {
        const [[current]] = await c.query(
          "SELECT rev FROM clinic_version WHERE id=1 FOR UPDATE",
        );
        if (rev !== current.rev) return false;
        const before = (await fetchRows(c, true)).db;
        if (!isDeepStrictEqual(snapshots.get(db), before)) return false;
        await writeRows(c, before, db);
        if (dentalHistory) {
          const { id, data } = dentalHistory;
          await c.execute("DELETE FROM odontogram_history WHERE visit_id=?", [
            id,
          ]);
          if (data) await writeHistory(c, id, "saved", data);
        }
        await c.query("UPDATE clinic_version SET rev=rev+1 WHERE id=1");
        return true;
      });
    },
    async sessionGet(hash) {
      const [[row]] = await pool.execute(
        "SELECT payload FROM sessions WHERE token_hash=? AND expires_at>?",
        [hash, Date.now()],
      );
      return row?.payload;
    },
    async sessionSet(hash, s) {
      await pool.execute("DELETE FROM sessions WHERE expires_at<=?", [
        Date.now(),
      ]);
      await pool.execute(
        "INSERT INTO sessions(token_hash,expires_at,payload) VALUES(?,?,?)",
        [hash, s.until, JSON.stringify(s)],
      );
    },
    async sessionDelete(hash) {
      await pool.execute("DELETE FROM sessions WHERE token_hash=?", [hash]);
    },
    async revoke(email) {
      await pool.execute("DELETE FROM sessions WHERE payload->>'$.email'=?", [
        email,
      ]);
    },
  };
}
export async function migrate(pool, snapshot) {
  snapshot.db.doctors ??= [];
  snapshot.db.procedures ??= [];
  snapshot.db.services ??= [];
  snapshot.db.medicines ??= [];
  snapshot.db.batches ??= [];
  snapshot.db.moves ??= [];
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    await c.execute("INSERT INTO clinic_version VALUES(1,?)", [snapshot.rev]);
    await writeRows(
      c,
      Object.fromEntries(Object.keys(groups).map((k) => [k, []])),
      snapshot.db,
    );
    if (!isDeepStrictEqual(snapshot, await fetchRows(c)))
      throw Error("Hasil migrasi berbeda");
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}

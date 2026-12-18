import { createHash, ECDH } from "node:crypto";
import { sendNotification } from "web-push";
import { jakarta } from "./schedule.mjs";
const hash = (x) => createHash("sha256").update(x).digest("hex");
export const owner = (a) =>
  hash(JSON.stringify([a.email, a.salt, a.role, a.patient]));
export function validSubscription(s) {
  try {
    const u = new URL(s.endpoint);
    const hosts = [
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "web.push.apple.com",
      "push.services.mozilla.com",
      "wns.windows.com",
      "notify.windows.com",
    ];
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      s.endpoint.length > 2048 ||
      !hosts.some((h) => u.hostname === h || u.hostname.endsWith("." + h))
    )
      return false;
    const { auth, p256dh } = s.keys;
    return (
      /^[\w-]{22}$/.test(auth) &&
      /^[\w-]{87}$/.test(p256dh) &&
      ECDH.convertKey(Buffer.from(p256dh, "base64url"), "prime256v1").length ===
        65
    );
  } catch {
    return false;
  }
}
export function reminders(db, now = jakarta()) {
  const time = Date.parse(now + ":00+07:00");
  const tomorrow = new Date(Date.parse(now.slice(0, 10)) + 86400000)
    .toISOString()
    .slice(0, 10);
  return db.visits
    .filter(
      (v) =>
        v.status === 0 &&
        v.date + "T" + v.time > now &&
        v.date + "T" + v.time < tomorrow + "T07:00",
    )
    .map((v) => {
      const ttl = Math.floor(
        (Date.parse(v.date + "T" + v.time + ":00+07:00") - time) / 1000,
      );
      return {
        patient: v.patient,
        key: "visit-" + v.id + "-" + v.date + "-" + v.time,
        ttl,
        title: "Pengingat janji temu",
        body:
          "Jadwal Anda " +
          v.date.split("-").reverse().join("/") +
          " pukul " +
          v.time +
          " WIB. Buka aplikasi untuk melihat detail.",
      };
    });
}
export function pushService(pool, deliver = sendNotification) {
  const publicKey = process.env.PUSH_PUBLIC_KEY,
    privateKey = process.env.PUSH_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  let init;
  const ensure = () =>
    (init ??= Promise.all([
      pool.query(
        "CREATE TABLE IF NOT EXISTS clinic_push (device CHAR(64) PRIMARY KEY, owner_id CHAR(64) NOT NULL, payload JSON NOT NULL, INDEX(owner_id))",
      ),
      pool.query(
        "CREATE TABLE IF NOT EXISTS clinic_sent (token CHAR(64) PRIMARY KEY, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
      ),
    ]).catch((e) => {
      init = null;
      throw e;
    }));
  async function send(device, payload, message) {
    const key = hash(device + message.key);
    const [r] = await pool.execute(
      "INSERT IGNORE INTO clinic_sent(token) VALUES(?)",
      [key],
    );
    if (!r.affectedRows) return false;
    try {
      await deliver(
        payload,
        JSON.stringify({ title: message.title, body: message.body, tag: key }),
        {
          TTL: Math.min(3600, message.ttl || 3600),
          timeout: 4500,
          vapidDetails: {
            subject: "https://klinik-drg-anindyajati.vercel.app",
            publicKey,
            privateKey,
          },
        },
      );
      return true;
    } catch (e) {
      if ([404, 410].includes(e.statusCode))
        await pool.execute("DELETE FROM clinic_push WHERE device=?", [device]);
      else await pool.execute("DELETE FROM clinic_sent WHERE token=?", [key]);
      console.warn("Push failed", e.statusCode || e.code || "delivery");
      return false;
    }
  }
  async function dispatch(db, adminEvent = null, onlyOwner = null, visitId) {
    await ensure();
    const [devices] = await pool.query("SELECT * FROM clinic_push");
    const accounts = new Map(db.accounts.map((a) => [owner(a), a]));
    const upcoming = reminders(
      visitId === undefined
        ? db
        : { visits: db.visits.filter((v) => v.id === visitId) },
    );
    let sent = 0;
    const jobs = [];
    for (const d of devices) {
      if (onlyOwner && onlyOwner !== d.owner_id) continue;
      const a = accounts.get(d.owner_id);
      if (!a) continue;
      const messages =
        a.role === "pasien"
          ? upcoming.filter((m) => m.patient === a.patient)
          : adminEvent
            ? [adminEvent]
            : [];
      for (const m of messages)
        jobs.push(async () => {
          if (await send(d.device, d.payload, m)) sent++;
        });
    }
    while (jobs.length) await Promise.all(jobs.splice(0, 6).map((fn) => fn()));
    return sent;
  }
  return {
    publicKey,
    dispatch,
    ensure,
    async daily(store) {
      await ensure();
      await pool.query(
        "DELETE FROM clinic_sent WHERE created < NOW() - INTERVAL 3 DAY",
      );
      const { db } = await store.read();
      const ids = new Set(db.accounts.map(owner));
      const [rows] = await pool.query(
        "SELECT DISTINCT owner_id FROM clinic_push",
      );
      for (const row of rows)
        if (!ids.has(row.owner_id))
          await pool.execute("DELETE FROM clinic_push WHERE owner_id=?", [
            row.owner_id,
          ]);
      return dispatch(db);
    },
    async device(account, action, sub) {
      await ensure();
      const id = hash(sub.endpoint),
        who = owner(account);
      if (action === "enable")
        await pool.execute(
          "INSERT INTO clinic_push(device,owner_id,payload) VALUES(?,?,?) ON DUPLICATE KEY UPDATE owner_id=?,payload=?",
          [id, who, JSON.stringify(sub), who, JSON.stringify(sub)],
        );
      if (action === "disable")
        await pool.execute(
          "DELETE FROM clinic_push WHERE device=? AND owner_id=?",
          [id, who],
        );
      const [rows] = await pool.execute(
        "SELECT device FROM clinic_push WHERE device=? AND owner_id=?",
        [id, who],
      );
      return !!rows.length;
    },
  };
}
export function adminMessage(type, rev) {
  return {
    key: type + "-" + rev,
    title: type === "visit" ? "Janji temu baru" : "Pendaftaran pasien baru",
    body: "Buka aplikasi klinik untuk melihat detail.",
  };
}

import { owner, adminMessage, validSubscription } from "./push.mjs";
import { Router, json } from "express";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
import { defaultDoctors, change, today } from "./clinic.mjs";
import { poliOf } from "./masters.mjs";
import { validateHistory } from "./odontogram-store.mjs";
import { whatsappConfig, sendInvoice } from "./whatsapp.mjs";
import { whatsappNumber } from "./invoice.mjs";
import { availability } from "./schedule.mjs";
import { inventory } from "./inventory/actions.mjs";
import { listUsers, manageUser } from "./users.mjs";
const derive = promisify(scrypt);
const secret = () => randomBytes(18).toString("base64url");
const digest = (code) => createHash("sha256").update(code).digest("hex");
const maxAdmins = 3;
const admins = (db) => db.accounts.filter((a) => a.role === "superadmin");
const fullMessage = "Kuota 3 superadmin sudah penuh.";
async function credentials(password) {
  const salt = secret(),
    code = secret();
  return {
    code,
    fields: {
      salt,
      hash: (await derive(password, salt, 64)).toString("hex"),
      recovery: digest(code),
    },
  };
}
export async function bootstrap(store, initialPassword) {
  let snap = await store.read();
  if (!snap.db.doctors?.length || !snap.db.procedures) {
    if (!snap.db.doctors?.length) snap.db.doctors = defaultDoctors();
    snap.db.procedures ??= [];
    if (!(await store.save(snap)))
      throw Error("Gagal menyiapkan master klinik.");
    snap = await store.read();
  }
  if (snap.db.accounts?.some((a) => a.role === "superadmin")) return;
  const password = initialPassword || secret();
  const { fields, code } = await credentials(password);
  snap.db.accounts = [
    { email: "admin@klinik.local", role: "superadmin", ...fields },
  ];
  fs.mkdirSync(".local", { recursive: true });
  const file =
    ".local/akses-superadmin" +
    (fs.existsSync(".local/akses-superadmin.txt") ? "-" + Date.now() : "") +
    ".txt";
  fs.writeFileSync(
    file,
    [
      "Klinik Gigi Drg. Anindyajati",
      "Email admin@klinik.local",
      "Kata sandi awal " +
        (initialPassword
          ? "sesuai ADMIN_PASSWORD pada saat inisialisasi"
          : password),
      "Kode pemulihan " + code,
      "Simpan secara pribadi lalu hapus berkas ini.",
    ].join("\n"),
    { mode: 0o600, flag: "wx" },
  );
  if (!(await store.save(snap))) throw Error("Gagal menyiapkan akun admin");
}
export function api(store, port, demo, online = false, push = null) {
  const router = Router(),
    sessions = new Map(),
    attempts = new Map();
  async function notify(db, event, who, visitId) {
    if (!push) return;
    try {
      await push.dispatch(db, event, who, visitId);
    } catch {
      console.warn("Pengiriman notifikasi gagal");
    }
  }
  router.get("/reminders", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (
      !push ||
      !process.env.CRON_SECRET ||
      req.get("authorization") !== "Bearer " + process.env.CRON_SECRET
    )
      return res.sendStatus(403);
    res.json({ sent: await push.daily(store) });
  });
  router.use(json({ limit: "4mb" }), (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      (!online &&
        !["localhost:" + port, "127.0.0.1:" + port].includes(
          req.headers.host,
        )) ||
      req.get("X-Clinic") !== "1" ||
      (req.headers.origin &&
        req.headers.origin !==
          (online ? "https://" : "http://") + req.headers.host)
    )
      return res.sendStatus(403);
    req.token = req.headers.cookie?.match(/(?:^|; )klinik=([^;]+)/)?.[1];
    next();
  });
  router.get("/status", async (req, res) => {
    try {
      const count = store.adminCount
        ? await store.adminCount()
        : admins((await store.read()).db).length;
      const notifications = push
        ? await push.ensure().then(
            () => true,
            () => false,
          )
        : false;
      const history = store.ensureHistory
        ? await store.ensureHistory().catch(() => false)
        : false;
      res.json({ ready: count > 0, notifications, history });
    } catch {
      res.json({ ready: false });
    }
  });
  router.get("/registration-options", async (req, res) => {
    if (online) return res.json({ superadmin: false });
    const count = store.adminCount
      ? await store.adminCount()
      : admins((await store.read()).db).length;
    res.json({ superadmin: count < maxAdmins });
  });
  router.post("/logout", async (req, res) => {
    if (req.token && store.sessionDelete)
      await store.sessionDelete(digest(req.token));
    sessions.delete(req.token);
    res.clearCookie("klinik");
    res.sendStatus(204);
  });
  router.post(["/register", "/login", "/reset"], async (req, res) => {
    const b = req.body || {},
      email = String(b.email || "")
        .trim()
        .toLowerCase(),
      password = b.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof password !== "string" ||
      password.length > 256
    )
      return res.status(400).send("Periksa email dan kata sandi.");
    const key = req.ip + req.path;
    let limit = attempts.get(key);
    if (!limit || limit.until < Date.now())
      attempts.set(key, (limit = { until: Date.now() + 60000, count: 0 }));
    if (++limit.count > 15)
      return res.status(429).send("Coba lagi dalam satu menit.");
    const snap = await store.read(),
      db = snap.db;
    let account = db.accounts.find((a) => a.email === email);
    if (req.path === "/login") {
      const hash = await derive(password, account?.salt || secret(), 64);
      if (!account || !timingSafeEqual(hash, Buffer.from(account.hash, "hex")))
        return res.status(401).send("Email atau kata sandi salah.");
      const token = secret();
      if (req.token && store.sessionDelete)
        await store.sessionDelete(digest(req.token));
      sessions.delete(req.token);
      for (const [k, s] of sessions)
        if (s.until < Date.now()) sessions.delete(k);
      const session = {
        email,
        version: account.salt,
        until: Date.now() + 3600000,
      };
      if (store.sessionSet) await store.sessionSet(digest(token), session);
      else sessions.set(token, session);
      return res
        .cookie("klinik", token, {
          httpOnly: true,
          secure: online,
          sameSite: "strict",
          maxAge: 3600000,
        })
        .json({ ok: true });
    }
    if (password.length < 12 || !password.trim())
      return res.status(400).send("Gunakan minimal 12 karakter.");
    if (req.path === "/register") {
      if (account)
        return res.status(409).send("Email sudah terdaftar. Silakan masuk.");
      const role = b.role === undefined ? "pasien" : b.role;
      if (role === "superadmin") {
        if (online)
          return res.status(403).send("Pendaftaran publik hanya untuk pasien.");
        const existing = admins(db);
        if (existing.length >= maxAdmins)
          return res.set("X-Admin-Full", "1").status(409).send(fullMessage);
        if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 150)
          return res.status(400).send("Periksa nama lengkap.");
        account = { email, role, name: b.name.trim() };
      } else if (role === "pasien") {
        try {
          change(db, {
            type: "patient",
            data: {
              name: b.name,
              phone: b.phone,
              birth: b.birth,
              gender: b.gender,
              allergy: "",
            },
          });
        } catch {
          return res
            .status(400)
            .send("Periksa data diri, tanggal lahir dan nomor telepon.");
        }
        account = { email, role: "pasien", patient: db.patients.at(-1).id };
      } else return res.status(400).send("Peran akun tidak valid.");
      db.accounts.push(account);
    } else if (
      !account ||
      account.recovery !== digest(String(b.code || "").trim())
    )
      return res.status(400).send("Email atau kode pemulihan salah.");
    const { fields, code } = await credentials(password);
    Object.assign(account, fields);

    if (!(await store.save(snap)))
      return res.status(409).send("Data berubah. Silakan ulangi.");
    for (const [k, s] of sessions) if (s.email === email) sessions.delete(k);
    if (store.revoke) await store.revoke(email);
    if (req.path === "/register" && account.role === "pasien")
      await notify(db, adminMessage("patient", snap.rev + 1), null, 0);
    res.json({ code });
  });
  router.use(async (req, res, next) => {
    if (!req.token) return res.sendStatus(401);
    const s = store.sessionGet
      ? await store.sessionGet(digest(req.token))
      : sessions.get(req.token);
    if (!s || s.until <= Date.now()) return res.sendStatus(401);
    req.snap = await store.read();
    req.account = req.snap.db.accounts.find(
      (a) => a.email === s.email && a.salt === s.version,
    );
    if (!req.account) return res.sendStatus(401);
    next();
  });
  router.post("/invoice/:id/whatsapp", async (req, res) => {
    const { account, snap } = req;
    const v = snap.db.visits.find((x) => x.id === Number(req.params.id));
    if (
      !v?.record ||
      v.fee === undefined ||
      (account.role !== "superadmin" && account.patient !== v.patient)
    )
      return res.sendStatus(404);
    const p = snap.db.patients.find((x) => x.id === v.patient);
    const number = whatsappNumber(p?.phone);
    const config = whatsappConfig();
    if (!config || !store.reserveInvoiceSend)
      return res
        .status(503)
        .json({
          error:
            "WhatsApp Business API belum dikonfigurasi. Gunakan Bagikan manual.",
        });
    if (!number || p.invoiceConsent !== number)
      return res
        .status(403)
        .json({
          error:
            "Nomor dan persetujuan WhatsApp perlu diverifikasi di Data Pasien.",
        });
    if (
      req.body?.phone !== number ||
      req.body?.patient !== p.id ||
      req.body?.fee !== v.fee ||
      req.body?.paid !== v.paid ||
      req.body?.updatedAt !== v.record.updatedAt
    )
      return res
        .status(409)
        .json({ error: "Data berubah. Muat ulang dan periksa tagihan." });
    try {
      const key = digest("invoice:" + v.id + ":" + number);
      if (!(await store.reserveInvoiceSend(key)))
        return res
          .status(429)
          .json({
            error:
              "Pengiriman sudah diminta dalam 5 menit terakhir. Periksa WhatsApp sebelum mengulangi.",
          });
      await sendInvoice(v, p, config);
      res.status(202).json({ accepted: true });
    } catch {
      res
        .status(502)
        .json({
          error:
            "Pengiriman belum terkonfirmasi. Periksa status WhatsApp Business sebelum mencoba kembali.",
        });
    }
  });
  router.route("/odontogram/:id").all(async (req, res) => {
    if (req.account.role !== "superadmin") return res.sendStatus(403);
    const visit = req.snap.db.visits.find(
      (v) => v.id === Number(req.params.id),
    );
    if (!visit || poliOf(visit) !== "Gigi") return res.sendStatus(404);
    const owner = digest(req.account.email);
    const version = JSON.stringify([
      visit.patient,
      visit.record?.updatedAt ?? null,
    ]);
    if (req.method === "GET") {
      const data = await store.loadHistory?.(visit.id, owner);
      return res.json({ version, enabled: !!store.loadHistory, ...data });
    }
    if (req.method !== "POST" || !store.saveDraft) return res.sendStatus(405);
    if (req.body?.version !== version) return res.sendStatus(409);
    let data;
    try {
      data = validateHistory(req.body, true);
    } catch (e) {
      return res.status(400).send(e.message);
    }
    if (!(await store.saveDraft(visit.id, owner, data, req.snap.rev)))
      return res.sendStatus(409);
    res.sendStatus(204);
  });
  router.post("/notifications", async (req, res) => {
    if (!push) return res.sendStatus(503);
    const { action, subscription: s } = req.body || {};
    if (
      !["enable", "disable", "status"].includes(action) ||
      !validSubscription(s)
    )
      return res.sendStatus(400);
    const enabled = await push.device(req.account, action, {
      endpoint: s.endpoint,
      keys: { p256dh: s.keys.p256dh, auth: s.keys.auth },
    });
    if (enabled && action === "enable" && req.account.role === "pasien")
      await notify(req.snap.db, null, owner(req.account));
    res.json({ enabled });
  });
  router.get("/slots", (req, res) => {
    const { db, rev } = req.snap,
      admin = req.account.role === "superadmin";
    const patient = admin ? Number(req.query.patient) : req.account.patient;
    const edit = admin
      ? db.visits.find((v) => v.id === Number(req.query.edit))
      : undefined;
    const doctor = db.doctors.find((d) => d.name === req.query.doctor);
    if (!doctor || !db.patients.some((p) => p.id === patient))
      return res.sendStatus(400);
    res.json({
      rev,
      dates: availability(db, doctor, patient, req.query.month, edit),
    });
  });
  function view(req, res) {
    const { role, patient, email } = req.account,
      { rev, db } = req.snap;
    const admin = role === "superadmin";
    res.json({
      rev,
      role,
      ...(admin
        ? {
            adminCount: admins(db).length,
            adminLimit: maxAdmins,
            users: listUsers(db),
            recovery: res.locals.recovery,
            signOut: res.locals.signOut,
          }
        : {}),
      email,
      demo,
      auth: true,
      pushKey: push?.publicKey,
      db: {
        ...(admin
          ? {
              procedures: db.procedures,
              services: db.services ?? [],
              medicines: db.medicines || [],
              batches: db.batches || [],
              moves: db.moves || [],
            }
          : {}),
        doctors: admin
          ? db.doctors
          : db.doctors
              .filter((d) => d.active)
              .map(({ name, poli, schedule, hours }) => ({
                hours,
                name,
                poli,
                schedule,
                active: true,
              })),
        patients: admin
          ? db.patients
          : db.patients.filter((p) => p.id === patient),
        visits: admin
          ? db.visits
          : db.visits.filter((v) => v.patient === patient),
      },
    });
  }
  router.get("/", view);
  router.post("/change", async (req, res) => {
    const snap = req.snap,
      { role, patient } = req.account,
      b = req.body || {};
    if (role !== "superadmin") {
      if (b.type !== "visit" || Number(b.data?.patient) !== patient)
        return res.sendStatus(403);
      if (b.data.date < today())
        return res.status(400).send("Pilih tanggal hari ini atau berikutnya.");
    }
    if (snap.rev !== b.rev)
      return res.status(409).send("Data berubah. Muat ulang halaman.");
    const patientsBefore = snap.db.patients.length;
    const emailBefore = req.account.email;
    let result;
    try {
      if (["userAdd", "userEdit", "userDelete"].includes(b.type)) {
        result = await manageUser(
          snap.db,
          req.account,
          b,
          credentials,
          maxAdmins,
        );
      } else if (
        ["drugAdd", "drugEdit", "drugArchive", "stockMove"].includes(b.type)
      ) {
        inventory(snap.db, b, emailBefore);
      } else {
        const old = snap.db.visits.find((v) => v.id === b.id);
        const dental = old && poliOf(old) === "Gigi";
        change(snap.db, b, emailBefore);
        if (["archiveRecord", "record", "editRecord"].includes(b.type)) {
          const visit =
            b.type === "archiveRecord" ? snap.db.visits.at(-1) : old;
          if (poliOf(visit) === "Gigi") {
            snap.dentalHistory = {
              id: visit.id,
              data: b.data.history ? validateHistory(b.data.history) : null,
            };
          }
        } else if (
          dental &&
          (["deleteVisit", "deleteRecord"].includes(b.type) ||
            (b.type === "editVisit" && !old.record))
        ) {
          snap.dentalHistory = { id: b.id };
        }
      }
    } catch (e) {
      return res.status(400).send(e.message);
    }
    if (!(await store.save(snap)))
      return res.status(409).send("Muat ulang halaman.");
    snap.rev++;
    if (b.type === "visit" || snap.db.patients.length > patientsBefore)
      await notify(
        snap.db,
        adminMessage(b.type === "visit" ? "visit" : "patient", snap.rev),
        null,
        b.type === "visit" ? snap.db.visits.at(-1).id : 0,
      );
    else if (b.type === "editVisit") await notify(snap.db, null, null, b.id);
    if (result?.revoke) {
      for (const [k, s] of sessions)
        if (s.email === result.revoke) sessions.delete(k);
      if (store.revoke) await store.revoke(result.revoke);
      if (result.revoke === req.account.email || b.id === emailBefore)
        res.locals.signOut = true;
    }
    res.locals.recovery = result?.recovery;
    view(req, res);
  });
  router.use((req, res) => res.sendStatus(404));
  router.use((err, req, res, next) =>
    res.status(500).send("Permintaan gagal."),
  );
  return router;
}

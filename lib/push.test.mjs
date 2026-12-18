import test from "node:test";
import assert from "node:assert/strict";
import {
  reminders,
  adminMessage,
  pushService,
  owner,
  validSubscription,
} from "./push.mjs";
import { generateVAPIDKeys, generateRequestDetails } from "web-push";
import { randomBytes } from "node:crypto";
import { jakarta } from "./schedule.mjs";
test("Pengingat WIB mengecualikan janji batal, lampau, selesai dan di luar periode", () => {
  const v = { id: 1, status: 0, patient: 2, date: "2026-12-31", time: "08:00" };
  const visits = [
    v,
    { ...v, time: "06:00" },
    { ...v, status: 4 },
    { ...v, status: 3 },
    { ...v, date: "2027-01-01", time: "06:30" },
    { ...v, date: "2027-01-01", time: "07:00" },
  ];
  const list = reminders({ visits }, "2026-12-31T06:00");
  assert.equal(list.length, 2);
  assert.equal(list[0].ttl, 7200);
  assert.match(list[1].body, /01\/01\/2027/);
});
test("Penerima sesuai peran, deduplikasi dan enkripsi Web Push", async () => {
  const keys = generateVAPIDKeys();
  process.env.PUSH_PUBLIC_KEY = keys.publicKey;
  process.env.PUSH_PRIVATE_KEY = keys.privateKey;
  const sub = {
    endpoint: "https://fcm.googleapis.com/fcm/send/test",
    keys: {
      auth: randomBytes(16).toString("base64url"),
      p256dh: generateVAPIDKeys().publicKey,
    },
  };
  assert(validSubscription(sub));
  assert(!validSubscription({ ...sub, endpoint: "https://localhost/test" }));
  const accounts = [
    { role: "superadmin" },
    { role: "pasien", patient: 1 },
    { role: "pasien", patient: 2 },
  ];
  const devices = accounts.map((a, i) => ({
    device: String(i),
    owner_id: owner(a),
    payload: { ...sub, endpoint: sub.endpoint + i },
  }));
  const seen = new Set(),
    out = [];
  const pool = {
    query: async () => [devices],
    execute: async (sql, [key]) => {
      const exists = seen.has(key);
      seen.add(key);
      return [{ affectedRows: exists ? 0 : 1 }];
    },
  };
  const p = pushService(pool, async (s, msg, options) => {
    assert(generateRequestDetails(s, msg, options).body.length);
    out.push(s.endpoint.slice(-1));
  });
  const date = new Date(Date.parse(jakarta().slice(0, 10)) + 86400000)
    .toISOString()
    .slice(0, 10);
  const db = {
    accounts,
    visits: [{ id: 1, patient: 2, status: 0, date, time: "05:00" }],
  };
  await p.dispatch(db, adminMessage("patient", 5), null, 0);
  await p.dispatch(db, adminMessage("visit", 6), null, 1);
  await p.dispatch(db);
  assert.deepEqual(out, ["0", "0", "2"]);
});

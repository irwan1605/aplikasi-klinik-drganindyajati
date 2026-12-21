import test from "node:test";
import assert from "node:assert/strict";
import { change, seed, today, doctors } from "./lib/clinic.mjs";
test("kunjungan sampai pembayaran", () => {
  const db = seed(false),
    run = (type, data = {}) =>
      change(db, { id: type === "patient" ? undefined : 1, type, data });
  run("patient", {
    name: "Test",
    gender: "Perempuan",
    birth: "2000-02-01",
    phone: "08000000",
    allergy: "",
  });
  db.doctors[0].hours = Array.from({ length: 7 }, (_, day) => ({
    day,
    start: "08:00",
    end: "10:00",
    duration: 30,
  }));
  const visit = {
    date: new Date(Date.parse(today()) + 86400000).toISOString().slice(0, 10),
    time: "08:00",
    doctor: doctors[0],
    patient: 1,
    reason: "Kontrol",
  };
  run("visit", visit);
  assert.throws(() => run("visit", visit));
  assert.throws(() => run("pay", { method: "QRIS" }));
  run("advance");
  run("advance");
  run("record", {
    s: "a",
    o: "b",
    a: "c",
    p: "d",
    chart: { 11: "Sehat" },
    fee: "50000",
    rx: "",
  });
  run("pay", { method: "QRIS" });
  assert.equal(db.visits[0].paid, "QRIS");
  assert.throws(() => run("pay", { method: "Tunai" }));
});

import { slots, validateHours } from "./lib/schedule.mjs";
test("sesi, batas waktu, irisan lintas dokter, koreksi dan pembatalan", () => {
  const db = seed(true),
    [a, b] = db.doctors;
  db.visits = [];
  const date = new Date(Date.parse(today()) + 86400000)
    .toISOString()
    .slice(0, 10);
  const day = new Date(date).getUTCDay();
  const session = { day, start: "08:00", end: "10:10", duration: 60 };
  assert.throws(() => validateHours([session, { ...session, start: "09:00" }]));
  assert.throws(() => validateHours([{ ...session, duration: 0 }]));
  assert.deepEqual(slots(db, a, 1, date), []);
  change(db, {
    type: "doctorSave",
    id: a.id,
    data: { ...a, hours: [session] },
  });
  b.hours = validateHours([{ ...session, duration: 30 }]);
  assert.deepEqual(slots(db, a, 1, date, null, date + "T08:00"), [
    { time: "09:00", duration: 60 },
  ]);
  const data = {
    doctor: a.name,
    patient: 1,
    date,
    time: "08:00",
    reason: "Uji",
  };
  const add = (patch) =>
    change(db, { type: "visit", data: { ...data, ...patch } });
  assert.throws(() => add({ time: "08:30" }));
  assert.throws(() => add({ date: today() }));
  add({});
  assert.throws(() => add({ patient: 2 }));
  assert.throws(() => add({ doctor: b.name, time: "08:30" }));
  change(db, { type: "editVisit", id: 1, data: { ...data, time: "09:00" } });
  add({ doctor: b.name, time: "08:30" });
  change(db, { type: "cancel", id: 1 });
  add({ patient: 2, time: "09:00" });
  assert.equal(db.visits.at(-1).duration, 60);
});

import { dentalMarks, facePoints } from "./lib/odontogram.mjs";
test("kode odontogram per gigi dan penanda tambahan", () => {
  for (const note of ["car", "36 car", "gigi 36 car", "O-car", "O car"])
    assert.deepEqual(dentalMarks(36, note), [{ code: "car", faces: "O" }]);
  assert.deepEqual(dentalMarks(36, "MOD car - nvt"), [
    { code: "car", faces: "MOD" },
    { code: "nvt" },
  ]);
  assert.deepEqual(dentalMarks(36, "OV amf; rct"), [
    { code: "amf", faces: "OV" },
    { code: "rct" },
  ]);
  assert.deepEqual(dentalMarks(36, "mis"), [{ code: "mis" }]);
  for (const note of ["37 car", "tanpa car", "caries", ""])
    assert.deepEqual(dentalMarks(36, note), []);
  assert.equal(facePoints(36).M, facePoints(46).D);
  assert.equal(facePoints(36).V, facePoints(26).L);
  assert.equal(facePoints(75).M, facePoints(36).M);
});

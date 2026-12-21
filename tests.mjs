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

import { meanings, describeTooth, bridgeAt } from "./lib/odontogram.mjs";
test("35 kode panduan, enam arah, dan kombinasi restorasi", () => {
  const list =
    "sou non une pre imv imx ano dia att abr car cfr nvt rrx mis mam amf gif cof fis inl onl fmc poc mpc gmc rct ipx meb pob pon abu prd fld acr ← → ↑ ↓ ↶ ↷".split(
      " ",
    );
  for (const code of list) {
    assert.equal(dentalMarks(36, code.toUpperCase())[0].code, code);
    assert.ok(describeTooth(36, code).includes(meanings[code]));
  }
  for (const note of [
    "ipx - poc",
    "prd - acr",
    "mis - pon",
    "pob - mis - pon",
    "O amf - rct",
  ]) {
    assert.deepEqual(
      dentalMarks(35, note).map((m) => m.code),
      note.replace("O ", "").split(" - "),
    );
  }
  assert.equal(describeTooth(36, "Catatan bebas"), "Catatan bebas");
});
test("penghubung jembatan berhenti pada gigi kosong dan beda bahan", () => {
  const row = [34, 35, 36, 37, 38],
    notes = {
      34: "pob - abu",
      35: "pob - mis - pon",
      36: "pob - abu",
      37: "meb",
    };
  assert.deepEqual(bridgeAt(row, 0, notes), {
    type: "pob",
    left: false,
    right: true,
  });
  assert.deepEqual(bridgeAt(row, 1, notes), {
    type: "pob",
    left: true,
    right: true,
  });
  assert.deepEqual(bridgeAt(row, 2, notes), {
    type: "pob",
    left: true,
    right: false,
  });
  assert.deepEqual(bridgeAt(row, 3, notes), {
    type: "meb",
    left: false,
    right: false,
  });
  assert.equal(bridgeAt(row, 4, notes), null);
});

import { addDentalCode, locations, surfaceCodes } from "./lib/odontogram.mjs";
test("klik permukaan mempertahankan catatan, menghindari duplikasi dan memisahkan kode seluruh gigi", () => {
  for (const face of Object.keys(locations)) {
    for (const code of surfaceCodes) {
      const note = addDentalCode(75, "Catatan awal", face, code);
      assert.equal(note, "Catatan awal; " + face + " " + code);
      assert.deepEqual(dentalMarks(75, note), [{ faces: face, code }]);
      assert.equal(addDentalCode(75, note, face, code), note);
    }
  }
  assert.equal(addDentalCode(36, "MOD car", "O", "car"), "MOD car");
  assert.equal(addDentalCode(36, "O car", "D", "nvt"), "O car; nvt");
  assert.equal(addDentalCode(36, "", "D", "cof"), "D cof");
});

import { changeDentalMark } from "./lib/odontogram.mjs";
test("edit satu permukaan tanpa menghapus catatan, simbol dan permukaan lain", () => {
  const entry = "Catatan bebas; MOD car - nvt; V gif; L fis";
  assert.equal(
    changeDentalMark(36, entry, "O", 0),
    "Catatan bebas; MD car - nvt; V gif; L fis",
  );
  assert.equal(
    changeDentalMark(36, entry, "O", 0, "cof"),
    "Catatan bebas; MD car; O cof - nvt; V gif; L fis",
  );
  assert.equal(changeDentalMark(36, entry, "V", 0), entry);
  assert.equal(changeDentalMark(36, "36 car - nvt", "O", 0), "nvt");
  assert.equal(changeDentalMark(36, "O-car; D cof", "D", 1), "O-car");
  assert.equal(changeDentalMark(75, "[75] M car", "M", 0), "");
  assert.equal(changeDentalMark(36, "O car; O cof; rct", "O", 1), "O car; rct");
  assert.equal(
    changeDentalMark(36, "O car; O cof; rct", "O", 2, "nvt"),
    "O car; O cof; nvt",
  );
  assert.equal(changeDentalMark(36, "MOD car - nvt", "O", 1), "MOD car");
  assert.equal(changeDentalMark(36, "O car; ↶; M gif", "O", 1), "O car; M gif");
});

test("satu kode untuk banyak permukaan gigi", () => {
  for (const faces of ["MOD", "DOM", "OMD", "DMO", "ODM", "MODM"]) {
    assert.equal(addDentalCode(36, "", faces, "car"), "MOD car");
  }
  const note = addDentalCode(
    36,
    "Catatan awal; O car - nvt; L gif",
    "DMO",
    "car",
  );
  assert.equal(note, "Catatan awal; MOD car - nvt; L gif");
  assert.equal(addDentalCode(36, note, "MD", "car"), note);
  assert.equal(
    changeDentalMark(36, note, "O", 0),
    "Catatan awal; MD car - nvt; L gif",
  );
  assert.equal(addDentalCode(36, "", "", "car"), "");
  assert.equal(addDentalCode(36, "", "MOD", "rct"), "rct");
  for (const code of surfaceCodes)
    assert.equal(addDentalCode(75, "", "LVDOM", code), "MODVL " + code);
});

import { planToothBatch } from "./lib/odontogram.mjs";
test("satu kode pada beberapa gigi, tanpa menimpa catatan dan tanpa duplikasi", () => {
  const before = { 35: "M gif", 36: "Catatan awal", 37: "MOD car - nvt" };
  const plan = planToothBatch([36, 37, 38], before, {}, "O", "car");
  assert.deepEqual(plan.notes, {
    35: "M gif",
    36: "Catatan awal; O car",
    37: "MOD car - nvt",
    38: "O car",
  });
  assert.equal(before[36], "Catatan awal");
  assert.deepEqual(
    planToothBatch([36, 37, 38], plan.notes, {}, "O", "car").notes,
    plan.notes,
  );
  assert.deepEqual(
    planToothBatch([75, 74], {}, { 75: "Karies" }, "DMO", "car").notes,
    { 75: "MOD car", 74: "MOD car" },
  );
  assert.deepEqual(planToothBatch([11, 21], {}, {}, "O", "nvt").notes, {
    11: "nvt",
    21: "nvt",
  });
  const large = { 37: "x".repeat(300) };
  assert.deepEqual(planToothBatch([36, 37], large, {}, "O", "car"), {
    notes: large,
    tooLong: [37],
  });
});

import { reviseToothBatch } from "./lib/odontogram.mjs";
test("edit dan hapus hanya kondisi yang cocok pada beberapa gigi", () => {
  const notes = {
    35: "O car",
    36: "MOD car - nvt",
    37: "Catatan awal; O car; L gif",
    38: "O car",
    48: "M car",
  };
  const group = [36, 37, 38, 48];
  const edited = reviseToothBatch(group, notes, {}, "O", "car", "cof");
  assert.deepEqual(edited.changed, [36, 37, 38]);
  assert.deepEqual(edited.notes, {
    35: "O car",
    36: "MD car - nvt; O cof",
    37: "Catatan awal; L gif; O cof",
    38: "O cof",
    48: "M car",
  });
  const removed = reviseToothBatch(group, edited.notes, {}, "O", "cof");
  assert.deepEqual(removed.notes, {
    35: "O car",
    36: "MD car - nvt",
    37: "Catatan awal; L gif",
    48: "M car",
  });
  assert.equal(notes[36], "MOD car - nvt");
  assert.equal(
    reviseToothBatch([36], notes, {}, "MO", "car", "amf").notes[36],
    "D car - nvt; MO amf",
  );
  assert.equal(
    reviseToothBatch([36], notes, {}, "", "nvt", "rct").notes[36],
    "MOD car; rct",
  );
  assert.equal(
    reviseToothBatch([36], { 36: "O car; O cof" }, {}, "O", "car", "cof")
      .notes[36],
    "O cof",
  );
  assert.deepEqual(
    reviseToothBatch([36], { 36: "Catatan" }, { 36: "Karies" }, "O", "car")
      .chart,
    {},
  );
  const big = { 36: "MOD car; " + "x".repeat(291), 37: "O car" };
  const blocked = reviseToothBatch([36, 37], big, {}, "O", "car", "cof");
  assert.deepEqual(blocked.tooLong, [36]);
  assert.deepEqual(blocked.notes, big);
});

import { recordChange, moveHistory } from "./lib/odontogram-history.mjs";
test("undo dan redo mengembalikan catatan dan kondisi sebagai satu langkah", () => {
  const empty = { past: [], future: [] };
  const before = {
    chart: { 36: "Karies" },
    notes: { 37: "MOD car", 38: "O car" },
  };
  const after = {
    chart: {},
    notes: { 36: "O cof", 37: "MD car; O cof", 38: "O cof" },
  };
  const history = recordChange(empty, before, after);
  assert.equal(history.past.length, 1);
  const undo = moveHistory(history, after);
  assert.deepEqual(undo.target.chart, before.chart);
  assert.deepEqual(undo.target.notes, before.notes);
  assert.deepEqual(moveHistory(undo.history, before, true).target, after);
  assert.equal(
    recordChange(undo.history, before, {
      ...before,
      notes: { ...before.notes },
    }),
    undo.history,
  );
  assert.equal(recordChange(undo.history, before, after).future.length, 0);
  assert.equal(moveHistory(empty, before), null);
});
test("satu sesi pengetikan satu langkah, riwayat dibatasi 100", () => {
  const group = {};
  let h = { past: [], future: [] };
  const state = (i) => ({ chart: {}, notes: { 11: String(i) } });
  for (let i = 0; i < 5; i++)
    h = recordChange(h, state(i), state(i + 1), group);
  assert.equal(h.past.length, 1);
  assert.deepEqual(moveHistory(h, state(5)).target.notes, state(0).notes);
  for (let i = 5; i < 115; i++) h = recordChange(h, state(i), state(i + 1));
  assert.equal(h.past.length, 100);
});
import { packHistory, unpackHistory } from "./lib/odontogram-history.mjs";
import { validateHistory } from "./lib/odontogram-store.mjs";
test("riwayat bertahan setelah simpan dan buka termasuk redo dan penghapusan", () => {
  const current = { chart: {}, notes: { 36: "O cof", 37: "L gif" } };
  const history = {
    past: [
      { chart: {}, notes: {} },
      { chart: { 36: "Karies" }, notes: { 37: "L gif" } },
    ],
    future: [
      { chart: {}, notes: { 38: "M car" } },
      { chart: {}, notes: { 37: "L gif" } },
    ],
  };
  const stored = validateHistory(
    JSON.parse(JSON.stringify(packHistory(history, current))),
  );
  assert.deepEqual(unpackHistory(stored, current), history);
  assert.throws(() =>
    validateHistory({ past: Array(101).fill({}), future: [] }),
  );
  assert.throws(() =>
    validateHistory({ past: [{ notes: { 36: "x".repeat(301) } }], future: [] }),
  );
});

import { resolveServices, serviceSubtotal } from "./lib/service-fees.mjs";
test("Qty layanan dihitung per baris dan harus bilangan bulat positif", () => {
  const db = {
    services: [
      { id: "a", price: 15000, active: true, poli: "Gigi" },
      { id: "b", price: 65000, active: true, poli: "Gigi" },
    ],
  };
  const rows = (a) =>
    resolveServices(
      db,
      { poli: "Gigi" },
      { serviceIds: ["a", "b"], serviceQuantities: { a, b: 3 } },
    );
  assert.equal(serviceSubtotal(rows(2)), 225000);
  for (const invalid of [0, -1, 1.5, 1000, "2", null, undefined])
    assert.throws(() => rows(invalid));
});
test("tarif lama satu layanan tetap berlaku saat menambah layanan lain", () => {
  const old = { id: "one", name: "Konsultasi", code: "K1", price: 55000 };
  const visit = { poli: "Gigi", record: { service: old } };
  const db = {
    services: [
      { ...old, active: false, price: 95000 },
      {
        id: "two",
        code: "L2",
        poli: "Gigi",
        active: true,
        name: "Administrasi",
        price: 15000,
      },
    ],
  };
  assert.deepEqual(resolveServices(db, visit, {}), [old]);
  assert.equal(
    serviceSubtotal(resolveServices(db, visit, { serviceIds: ["one", "two"] })),
    70000,
  );
});

import { whatsappNumber, invoiceGroups } from "./lib/invoice.mjs";
test("nomor WhatsApp dan rincian tagihan untuk PDF", () => {
  assert.equal(whatsappNumber("0812 3456-7890"), "6281234567890");
  assert.equal(whatsappNumber("+62 812 3456 7890"), "6281234567890");
  assert.equal(whatsappNumber("+81 9012345678"), "819012345678");
  assert.equal(whatsappNumber("0812?text=note"), "");
  assert.equal(whatsappNumber(null), "");
  const groups = invoiceGroups({
    record: {
      procedures: [{ price: 40000, qty: 2 }],
      drugs: [{ price: 1000, qty: 5 }],
    },
    fee: 105000,
  });
  assert.equal(groups[0][1][0].price, 20000);
  assert.deepEqual(
    groups.map(([name]) => name),
    ["Layanan", "Tindakan", "Obat"],
  );
});
import { sendInvoice, whatsappConfig } from "./lib/whatsapp.mjs";
test("WhatsApp hanya mengirim PDF tagihan ke nomor terverifikasi dengan templat", async () => {
  const db = seed(true),
    visit = db.visits[0],
    patient = { ...db.patients[0], phone: "081234567890" };
  const config = whatsappConfig({
    WHATSAPP_ACCESS_TOKEN: "dummy",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_INVOICE_TEMPLATE: "tagihan_klinik",
  });
  assert.equal(whatsappConfig({}), null);
  const calls = [];
  const fake = async (url, options) => {
    calls.push(url);
    if (url.endsWith("/media")) {
      const file = options.body.get("file");
      assert.equal(file.type, "application/pdf");
      assert.equal(await file.slice(0, 4).text(), "%PDF");
      return Response.json({ id: "mock_media" });
    }
    const request = JSON.parse(options.body);
    assert.equal(request.to, "6281234567890");
    assert.equal(
      request.template.components[0].parameters[0].document.id,
      "mock_media",
    );
    assert.equal(request.template.name, "tagihan_klinik");
    return Response.json({ messages: [{ id: "mock_message" }] });
  };
  await assert.rejects(sendInvoice(visit, patient, config, fake));
  assert.equal(calls.length, 0);
  patient.invoiceConsent = "6281234567890";
  assert.equal(await sendInvoice(visit, patient, config, fake), "mock_message");
  assert.equal(calls.length, 2);
  patient.phone = "081234567891";
  await assert.rejects(sendInvoice(visit, patient, config, fake));
  assert.equal(calls.length, 2);
});

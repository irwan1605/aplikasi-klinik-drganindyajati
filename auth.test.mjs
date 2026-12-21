import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { api, bootstrap } from "./lib/auth.mjs";
import { seed, today, doctors } from "./lib/clinic.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
test("hak pasien, superadmin, sesi dan pemulihan sekali pakai", async (t) => {
  let state = { rev: 0, db: seed(true) };
  const tomorrow = new Date(Date.parse(today()) + 86400000)
    .toISOString()
    .slice(0, 10);
  state.db.doctors[0].hours = Array.from({ length: 7 }, (_, day) => ({
    day,
    start: "18:00",
    end: "21:00",
    duration: 15,
  }));
  const store =
    process.env.TEST_MYSQL === "1"
      ? await (await import("./mysql-test-store.mjs")).temporaryStore(t, state)
      : {
          read: () => structuredClone(state),
          save(s) {
            state = { rev: s.rev + 1, db: s.db };
            return true;
          },
        };
  if (store.reserveInvoiceSend) {
    const key = "a".repeat(64);
    assert.equal(await store.reserveInvoiceSend(key), true);
    assert.equal(await store.reserveInvoiceSend(key), false);
  }
  const cwd = process.cwd();
  try {
    process.chdir(mkdtempSync(join(tmpdir(), "klinik-test-")));
    await bootstrap(store, "test-password-123");
  } finally {
    process.chdir(cwd);
  }
  const app = express(),
    server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const { port } = server.address();
  app.use("/api", api(store, port, true));
  let cookie = "";
  async function call(path, body, status = 200) {
    const r = await fetch("http://127.0.0.1:" + port + "/api/" + path, {
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
      headers: { cookie, "Content-Type": "application/json", "X-Clinic": "1" },
    });
    if (status === 0) return r.status;
    assert.equal(r.status, status, path);
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    if (status === 200) return r.json();
  }
  await call("", undefined, 401);
  const user = {
    email: "contoh@example.test",
    password: "test-password-456",
    role: "pasien",
    name: "Pasien Uji",
    phone: "0800123456",
    gender: "Perempuan",
    birth: "2000-02-03",
  };

  await call("register", { ...user, role: "unknown" }, 400);
  const { code } = await call("register", user);
  await call("register", user, 409);
  await call("login", user);

  const patientView = await call("");
  await call("invoice/1/whatsapp", {}, 404);
  assert.equal(patientView.db.services, undefined);
  for (const type of ["serviceSave", "serviceDelete"])
    await call("change", { type, rev: patientView.rev, data: {} }, 403);
  await call("odontogram/1", undefined, 403);
  await call("odontogram/1", {}, 403);
  const { role, db, rev } = patientView;
  assert(!patientView.users);
  assert(!db.medicines && !db.batches && !db.moves);
  await call("change", { type: "drugAdd", rev, data: {} }, 403);
  await call("change", { type: "stockMove", rev, data: {} }, 403);

  for (const type of [
    "userAdd",
    "userEdit",
    "userDelete",
    "patient",
    "deletePatient",
    "editVisit",
    "deleteVisit",
    "editRecord",
    "deleteRecord",
    "editBill",
    "deleteBill",
  ]) {
    await call("change", { type, id: 1, data: { patient: 13 }, rev }, 403);
  }
  assert.equal(role, "pasien");
  assert.equal(db.patients.length, 1);
  assert.equal(db.visits.length, 0);
  assert(!db.accounts);
  await call("change", { type: "advance", id: 1, rev }, 403);
  await call("change", { type: "visit", data: { patient: 1 }, rev }, 403);
  const url =
    "slots?" +
    new URLSearchParams({ month: tomorrow.slice(0, 7), doctor: doctors[0] });
  assert((await call(url)).dates[tomorrow].some((s) => s.time === "20:00"));
  const booking = {
    type: "visit",
    data: {
      patient: db.patients[0].id,
      time: "20:00",
      date: tomorrow,
      doctor: doctors[0],
      reason: "Tes",
    },
    rev,
  };
  await call(
    "change",
    { ...booking, data: { ...booking.data, time: "17:59" } },
    400,
  );
  if (process.env.TEST_MYSQL === "1") {
    await call("change", booking);
    await call("change", booking, 409);
  } else {
    const results = await Promise.all([
      call("change", booking, 0),
      call("change", booking, 0),
    ]);
    assert.deepEqual(results.sort(), [200, 409]);
  }
  assert(!(await call(url)).dates[tomorrow].some((s) => s.time === "20:00"));
  assert.equal((await call("")).db.visits.length, 1);
  const reset = { email: user.email, password: "new-test-password", code };
  await call("reset", reset);
  await call("", undefined, 401);
  await call("reset", reset, 400);
  await call("login", user, 401);
  await call("login", reset);
  await call("logout", {}, 204);
  await call("", undefined, 401);
  await call("login", {
    email: "admin@klinik.local",
    password: "test-password-123",
  });
  const admin = await call("");
  assert.equal(admin.role, "superadmin");
  assert.equal(admin.db.patients.length, 13);
  assert(!admin.db.accounts);
  assert.equal(admin.adminCount, 1);
  const create = (n) => {
    const email = "admin" + n + "@example.test";

    return {
      name: "Admin " + n,
      email,
      password: "test-admin-password",
      role: "superadmin",
    };
  };
  const second = create(2);

  await call("register", second);
  assert.deepEqual(await call("registration-options"), { superadmin: true });
  const third = create(3),
    fourth = create(4);
  await call("register", third);
  assert.deepEqual(await call("registration-options"), { superadmin: false });
  await call("register", fourth, 409);

  await call("login", third);
  const final = await call("");
  assert.equal(final.role, "superadmin");
  assert.equal(final.adminCount, 3);
  assert.equal(final.db.patients.length, 13);
  await call("register", { ...user, email: "patient-after-cap@example.test" });
  assert.deepEqual(await call("registration-options"), { superadmin: false });
  async function update(type, id, data, status = 200) {
    const { rev } = await call("");
    return call("change", { rev, type, id, data }, status);
  }
  assert(!final.users.some((a) => a.hash || a.salt || a.recovery));
  await update("userDelete", third.email, {}, 400);
  await update("userEdit", third.email, { ...third, role: "pasien" }, 400);
  await update("userAdd", null, fourth, 400);
  await update("userDelete", second.email);
  const added = await update("userAdd", null, fourth);
  assert(added.recovery);
  await update("userEdit", fourth.email, {
    ...fourth,
    email: "edit@example.test",
    name: "Edited",
  });
  await call("login", fourth, 401);
  const newUser = { ...user, email: "testuser@example.test" };
  const addedPatient = await update("userAdd", null, newUser);
  const pid = addedPatient.db.patients.at(-1).id;
  await update("userEdit", newUser.email, { ...newUser, name: "Pasien Baru" });
  await update("deletePatient", pid, {}, 400);
  await update("userDelete", newUser.email);
  assert.equal((await call("")).db.patients.at(-1).name, "Pasien Baru");
  await update("deletePatient", pid);
  await update("userAdd", null, { ...newUser, patient: 1 });
  await update("deletePatient", 1, {}, 400);
  await update("editVisit", 3, {
    patient: 3,
    date: tomorrow,
    time: "18:45",
    doctor: doctors[0],
    reason: "Revisi",
    status: "1",
  });
  const history = {
    past: [{ chart: { 11: null } }],
    future: [{ notes: { 36: "O cof", 37: "O cof" } }],
  };
  if (store.loadHistory) {
    const { version } = await call("odontogram/1");
    const draft = {
      version,
      ...history,
      current: { chart: { 11: "Sehat" }, notes: { 36: "O car" } },
    };
    await call(
      "odontogram/1",
      { ...draft, past: [{ notes: { 99: "O car" } }] },
      400,
    );
    await call("odontogram/1", draft, 204);
    const restored = await call("odontogram/1");
    assert.equal(restored.draft, true);
    assert.deepEqual(restored.current, draft.current);
    assert.equal((await call("")).db.visits[0].record.notes, undefined);
    assert.equal(await store.loadHistory(1, "different-owner"), undefined);
  }
  await update("editRecord", 1, {
    history,
    s: "A",
    o: "B",
    a: "C",
    p: "D",
    rx: "",
    chart: { 11: "Sehat" },
  });
  if (store.loadHistory) {
    const restored = await call("odontogram/1");
    assert.equal(restored.draft, false);
    assert.deepEqual(restored.future, history.future);
    assert.deepEqual(restored.past, history.past);
    assert.equal((await call("")).db.visits[0].record.history, undefined);
  }
  await update("editBill", 1, {
    method: "QRIS",
    fee: "70000",
    paidOn: today(),
  });
  const edited = (await call("")).db.visits[0];
  assert.equal(edited.record.p, "D");
  assert.equal(edited.fee, 70000);
  await update("deleteRecord", 1, {}, 400);
  await update("deleteBill", 1);
  await update("deleteRecord", 1);
  if (store.loadHistory)
    assert.equal((await call("odontogram/1")).past, undefined);
  await update("deleteVisit", 2);
  await update("deletePatient", 2);
  await update("patient", 3, { ...user, name: "Profil revisi", allergy: "" });
  const after = (await call("")).db;
  const med = {
    code: "TEST",
    name: "Obat uji",
    unit: "tablet",
    min: 3,
    category: "Test",
    price: 3000,
  };
  const drug = (await update("drugAdd", null, med)).db.medicines[0];
  await update("drugEdit", drug.id, { ...med, name: "Revisi" });
  const received = await update("stockMove", drug.id, {
    kind: "in",
    lot: "Lot 01",
    qty: 8,
    expiry: "2099-01-01",
    buy: 1000,
    supplier: "Tes",
  });
  const batch = received.db.batches[0].id;
  await update(
    "stockMove",
    drug.id,
    { kind: "out", batch, qty: 9, note: "Tes" },
    400,
  );
  await update("stockMove", drug.id, {
    kind: "out",
    batch,
    qty: 3,
    note: "Tes",
  });
  const stock = (await call("")).db;
  assert.equal(stock.moves.length, 2);
  assert.equal(stock.moves[1].balance, 5);
  assert.equal(stock.medicines[0].name, "Revisi");
  const soap = {
    s: "A",
    o: "B",
    a: "C",
    p: "D",
    rx: "",
    chart: {},
    fee: "50000",
  };
  const line = { drug: drug.id, qty: 3, instructions: "Catatan uji", price: 1 };
  await update("record", 1, { ...soap, drugs: [{ ...line, qty: 6 }] }, 400);
  assert.equal((await call("")).db.moves.length, 2);
  const saved = await update("record", 1, { ...soap, drugs: [line] });
  assert.equal(saved.db.visits[0].fee, 59000);
  assert.equal(saved.db.moves.at(-1).balance, 2);
  assert.equal(saved.db.moves.at(-1).actor, third.email);
  await update("editRecord", 1, { ...soap, drugs: [line] });
  assert.equal((await call("")).db.moves.length, 3);
  await update(
    "stockMove",
    drug.id,
    { kind: "out", batch, qty: 1, note: "Duplikat", visit: 1 },
    400,
  );
  await update("editRecord", 1, { ...soap, drugs: [] }, 400);
  await update("editRecord", 1, {
    ...soap,
    drugs: [{ ...line, qty: 2 }],
    confirmCorrection: true,
  });
  const updated = await call("");
  assert.equal(updated.db.moves.at(-1).balance, 3);
  assert.equal(updated.db.visits[0].fee, 56000);
  const provider = {
    name: "Dokter Uji",
    code: "DU",
    poli: "Umum",
    active: true,
    sip: "TEST",
  };
  const doctor = (await update("doctorSave", null, provider)).db.doctors.at(-1);
  await update("doctorSave", doctor.id, { ...provider, active: false });
  const treatment = {
    code: "TU",
    name: "Tindakan uji",
    price: "25000",
    poli: "Gigi",
    active: true,
  };
  const item = (await update("procedureSave", null, treatment)).db
    .procedures[0];
  const procedures = [{ id: item.id, qty: 2, price: 1 }];
  await update(
    "editRecord",
    1,
    { ...soap, procedures: [...procedures, ...procedures] },
    400,
  );
  await update("editRecord", 1, { ...soap, procedures });
  await update("procedureSave", item.id, { ...treatment, price: "40000" });
  await update("editRecord", 1, { ...soap, procedures });
  assert.equal((await call("")).db.visits[0].fee, 106000);
  const tariff = {
    code: "LG1",
    name: "Konsultasi",
    category: "Dokter",
    poli: "Gigi",
    price: "65000",
    active: true,
  };
  const serviceId = (await update("serviceSave", null, tariff)).db.services[0]
    .id;
  await update("serviceSave", null, tariff, 400);
  const general = (
    await update("serviceSave", null, { ...tariff, code: "LU1", poli: "Umum" })
  ).db.services.at(-1);
  await update("editRecord", 1, { ...soap, serviceId: general.id }, 400);
  await update("serviceSave", serviceId, { ...tariff, active: false });
  await update("editRecord", 1, { ...soap, serviceId }, 400);
  await update("serviceSave", serviceId, tariff);
  const priced = await update("editRecord", 1, {
    ...soap,
    procedures,
    serviceId,
    fee: "1",
  });
  assert.equal(priced.db.visits[0].fee, 121000);
  assert.equal(priced.db.visits[0].record.services[0].name, tariff.name);
  await update("serviceSave", serviceId, { ...tariff, price: "90000" });
  await update("serviceDelete", serviceId, {});
  const retained = await update("editRecord", 1, {
    ...soap,
    procedures,
    serviceId,
  });
  assert.equal(retained.db.visits[0].fee, 121000);
  assert.equal(retained.db.services.length, 1);
  const secondFee = (
    await update("serviceSave", null, {
      ...tariff,
      code: "LG2",
      name: "Administrasi",
      price: "15000",
    })
  ).db.services.at(-1);
  const serviceIds = [serviceId, secondFee.id];
  await update(
    "editRecord",
    1,
    { ...soap, serviceIds: [serviceId, serviceId] },
    400,
  );
  await update(
    "editRecord",
    1,
    { ...soap, serviceIds: [serviceId, general.id] },
    400,
  );
  const multiple = await update("editRecord", 1, {
    ...soap,
    procedures,
    serviceIds,
    fee: "1",
  });
  assert.equal(multiple.db.visits[0].fee, 136000);
  assert.deepEqual(
    multiple.db.visits[0].record.services.map((s) => s.price),
    [65000, 15000],
  );
  await update("serviceSave", secondFee.id, {
    ...tariff,
    code: "LG2",
    name: "Administrasi",
    price: "22000",
  });
  const again = await update("editBill", 1, { method: "", serviceIds });
  assert.equal(again.db.visits[0].fee, 136000);
  const serviceQuantities = { [serviceId]: 1, [secondFee.id]: 3 };
  const withQty = await update("editRecord", 1, {
    ...soap,
    procedures,
    serviceIds,
    serviceQuantities,
    fee: "1",
  });
  assert.equal(withQty.db.visits[0].fee, 166000);
  const reopened = (await call("")).db.visits[0];
  assert.deepEqual(
    reopened.record.services.map((s) => s.qty),
    [1, 3],
  );
  assert.equal(reopened.record.services[1].price, 15000);
  const corrected = await update("editBill", 1, {
    method: "",
    serviceIds,
    serviceQuantities: { ...serviceQuantities, [secondFee.id]: 2 },
  });
  assert.equal(corrected.db.visits[0].fee, 151000);
  await update(
    "editRecord",
    1,
    {
      ...soap,
      procedures,
      serviceIds,
      serviceQuantities: { ...serviceQuantities, [secondFee.id]: 0 },
    },
    400,
  );
  const reduced = await update("editBill", 1, {
    method: "",
    serviceIds: [serviceId],
  });
  assert.equal(reduced.db.visits[0].fee, 121000);
  const manual = await update("editBill", 1, {
    fee: "50000",
    method: "",
    serviceId: "",
  });
  assert.equal(manual.db.visits[0].fee, 106000);
  assert.deepEqual(manual.db.visits[0].record.services, []);
  await update("editBill", 1, { fee: "50000", method: "" });
  await update("pay", 1, { method: "QRIS" });
  await update("editRecord", 1, { ...soap, serviceIds: [secondFee.id] }, 400);
  await update("editRecord", 1, { ...soap, procedures: [] }, 400);
  await update("editRecord", 1, { ...soap, drugs: [line] }, 400);
  await update("deleteVisit", 1, {}, 400);
  assert.equal(after.patients[1].id, 3);
  assert.equal(after.patients[1].name, "Profil revisi");
  assert.equal(after.visits[1].reason, "Revisi");
  assert.equal(after.visits[0].record, undefined);
  const beforeArchive = (await call("")).db;
  const archive = {
    ...soap,
    patient: 1,
    doctorId: beforeArchive.doctors[0].id,
    time: "10:30",
    reason: "Uji arsip",
    examDate: "2023-04-12",
    notes: { 11: "Gigi tetap", 51: "Gigi sulung" },
    chart: { 11: "Sehat", 51: "Hilang" },
  };
  delete archive.fee;
  for (const examDate of ["2023-02-29", tomorrow, "1800-01-01"])
    await update("archiveRecord", null, { ...archive, examDate }, 400);
  await update("archiveRecord", null, { ...archive, notes: { 99: "X" } }, 400);
  const historical = (
    await update("archiveRecord", null, archive)
  ).db.visits.at(-1);
  await update("archiveRecord", null, archive, 400);
  await update("editRecord", historical.id, {
    ...archive,
    examDate: "2023-04-11",
  });
  const savedHistory = (await call("")).db;
  const h = savedHistory.visits.at(-1);
  assert.equal(h.record.examDate, "2023-04-11");
  assert.equal(h.record.recordedAt, historical.record.recordedAt);
  assert.deepEqual(h.record.chart, archive.chart);
  assert.equal(h.fee, undefined);
  assert.deepEqual(savedHistory.moves, beforeArchive.moves);
  await update("editRecord", 1, { ...soap, examDate: "2023-04-12" });
  const billed = (await call("")).db.visits[0];
  assert.equal(billed.date, beforeArchive.visits[0].date);
  assert.equal(billed.paidOn, beforeArchive.visits[0].paidOn);
  assert.equal(billed.fee, 106000);
  await call("login", newUser);
  const portal = await call("");
  assert.deepEqual(portal.db.visits.at(-1).record.notes, {
    11: "Gigi tetap",
    51: "Gigi sulung",
  });
  await call(
    "change",
    { type: "archiveRecord", data: archive, rev: portal.rev },
    403,
  );
  assert.equal(portal.db.visits[0].fee, 106000);
  assert.equal(portal.db.visits[0].record.procedures[0].price, 25000);
  assert(
    !portal.db.procedures &&
      !portal.db.doctors.some((d) => d.sip || d.name === provider.name),
  );
  assert.equal(portal.db.visits[0].record.drugs[0].qty, 2);
  assert(!portal.db.moves);
  assert.equal((await call("")).db.patients[0].id, 1);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { inventory } from "./actions.mjs";
import { balances } from "./stock.mjs";
import { report, catalog } from "../reports/catalog.mjs";
import { seed, today } from "../clinic.mjs";
test("saldo historis, batas minimum, kedaluwarsa, dan nilai batch", () => {
  const db = seed(false);
  let id;
  const run = (type, data, day = "2026-01-01") =>
    inventory(db, { type, id, data }, "tes", day);
  const info = {
    name: "Uji",
    code: "AA",
    unit: "box",
    category: "tes",
    min: 5,
    price: 200,
  };
  run("drugAdd", info);
  id = db.medicines[0].id;
  assert.throws(() => run("drugAdd", info));
  const receive = {
    kind: "in",
    lot: "abc",
    qty: 12,
    buy: 100,
    supplier: "contoh",
    expiry: "2026-02-20",
  };
  run("stockMove", receive);
  const batch = db.batches[0].id;
  assert.throws(() => run("drugEdit", { ...info, unit: "botol" }));
  const out = { kind: "out", batch, qty: 8, note: "Uji" };
  assert.throws(() => run("stockMove", { ...out, qty: 13 }));
  run("stockMove", out, "2026-01-02");
  assert.equal(balances(db, "2026-01-01").items[0].qty, 12);
  assert.equal(balances(db, "2026-01-02").items[0].state, "Menipis");
  run("stockMove", { ...out, kind: "count", qty: 6 }, "2026-01-05");
  assert.equal(balances(db, "2026-01-05").items[0].value, 600);
  assert.equal(balances(db, "2026-02-01").batches[0].state, "≤ 30 hari");
  assert.equal(balances(db, "2026-02-20").items[0].qty, 0);
  assert.throws(() => run("stockMove", { ...out, qty: 1 }, "2026-02-20"));
  assert.throws(() => run("drugArchive", {}, "2026-02-20"));
  run("stockMove", { ...out, kind: "discard", qty: 6 }, "2026-02-20");
  run("drugArchive", {}, "2026-02-20");
  for (const name of catalog.Farmasi) {
    const r = report(db, { name, start: "2026-01-01", end: "2026-02-20" });
    assert(r.rows.every((row) => row.length === r.columns.length));
    if (name === "Pembelian obat") assert.equal(r.rows[0].at(-1), 1200);
  }
});
test("20 laporan dapat dihitung, periode penerimaan berbeda dari kunjungan", () => {
  const db = seed(true);
  for (const name of Object.values(catalog).flat()) {
    const r = report(db, { name, start: today(), end: today() });
    assert(r.rows.every((row) => row.length === r.columns.length));
  }
  db.visits[0].date = "2001-01-01";
  const r = (name) => report(db, { name, start: today(), end: today() });
  assert.equal(r("Kunjungan").rows.length, 11);
  assert.equal(r("Penerimaan").rows.length, 2);
  assert.equal(r("Metode pembayaran").rows[0][2], 500000);
  assert.equal(r("Tagihan").rows.length, 1);
});
test("resep multibatch, koreksi, harga historis, laporan dan stok kurang", async () => {
  const { change } = await import("../clinic.mjs");
  const db = seed(true),
    v = db.visits[2];
  const run = (type, id, data) => inventory(db, { type, id, data }, "demo");
  const med = {
    code: "DR1",
    name: "Uji",
    category: "A",
    unit: "unit",
    min: 1,
    price: 2000,
  };
  run("drugAdd", null, med);
  const drug = db.medicines[0].id;
  for (const [lot, expiry] of [
    ["B", "2099-12-01"],
    ["A", "2099-01-01"],
  ]) {
    run("stockMove", drug, {
      kind: "in",
      qty: 4,
      lot,
      expiry,
      buy: 100,
      supplier: "tes",
    });
  }
  const save = (type, drugs, confirmCorrection = false) =>
    change(
      db,
      {
        type,
        id: v.id,
        data: {
          s: "s",
          o: "o",
          a: "a",
          p: "p",
          rx: "",
          fee: "10000",
          chart: {},
          drugs,
          confirmCorrection,
        },
      },
      "admin",
    );
  assert.throws(() =>
    save("record", [
      { drug, qty: 1 },
      { drug: "missing", qty: 3 },
    ]),
  );
  assert.equal(v.record, undefined);
  assert.equal(db.moves.length, 2);
  save("record", [{ drug, qty: 6 }]);
  assert.deepEqual(
    db.moves.slice(2).map((m) => [m.lot, m.delta]),
    [
      ["A", -4],
      ["B", -2],
    ],
  );
  assert.equal(v.fee, 22000);
  run("drugEdit", drug, { ...med, price: 4000 });
  save("editRecord", [{ drug, qty: 7 }]);
  assert.equal(v.fee, 24000);
  assert.equal(db.moves.at(-1).delta, -1);
  save("editRecord", [{ drug, qty: 3 }], true);
  assert.equal(balances(db).items[0].qty, 5);
  assert.equal(v.fee, 16000);
  change(db, {
    type: "editBill",
    id: v.id,
    data: { fee: "20000", method: "" },
  });
  assert.equal(v.fee, 26000);
  const result = (name) => report(db, { name, start: today(), end: today() });
  assert.equal(result("Resep").rows[0].at(-1), 6000);
  assert.deepEqual(result("Piutang").rows[0].slice(-3), [20000, 6000, 26000]);
  save("editRecord", [], true);
  assert.equal(v.fee, 20000);
  assert.equal(balances(db).items[0].qty, 8);
});

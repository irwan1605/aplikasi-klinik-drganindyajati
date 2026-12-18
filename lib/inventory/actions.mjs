import { randomUUID } from "node:crypto";
import { today } from "../clinic.mjs";
import { balances, kinds } from "./stock.mjs";
function check(ok, message) {
  if (!ok) throw Error(message);
}
function number(x, min = 0) {
  check(
    /^\d{1,9}$/.test(String(x)) && Number(x) >= min,
    "Masukkan bilangan bulat minimal " + min + " (maksimal 9 digit).",
  );
  return Number(x);
}
export function inventory(db, { type, id, data = {} }, actor, day = today()) {
  db.medicines ??= [];
  db.batches ??= [];
  db.moves ??= [];
  const field = (key, optional = false) => {
    const s = String(data[key] ?? "").trim();
    check(
      (optional || s) && s.length <= 200,
      "Lengkapi data obat dan transaksi (maksimal 200 karakter per kolom).",
    );
    return s;
  };
  let drug = db.medicines.find((i) => i.id === id);
  if (type === "drugAdd" || type === "drugEdit") {
    const info = {
      name: field("name"),
      code: field("code").toUpperCase(),
      unit: field("unit"),
      category: field("category"),
      shelf: field("shelf", true),
      min: number(data.min),
      price: number(data.price),
    };
    check(
      !db.medicines.some(
        (i) => i.code === info.code && (type === "drugAdd" || i !== drug),
      ),
      "Kode obat sudah digunakan.",
    );
    if (type === "drugAdd") {
      drug = { id: randomUUID(), created: day, ...info };
      db.medicines.push(drug);
    } else {
      check(drug, "Obat tidak ditemukan.");
      check(
        drug.unit === info.unit || !db.moves.some((m) => m.drug === id),
        "Satuan tidak dapat diganti setelah stok dicatat.",
      );
      Object.assign(drug, info);
    }
  } else {
    check(drug, "Obat tidak ditemukan.");
    const item = balances(db, day).items.find((i) => i.id === id);
    if (type === "drugArchive") {
      check(!item.physical, "Kosongkan stok fisik sebelum mengarsipkan obat.");
      drug.archived = !drug.archived;
    } else {
      check(
        type === "stockMove" &&
          !drug.archived &&
          Object.hasOwn(kinds, data.kind) &&
          data.kind !== "correction",
        "Transaksi tidak tersedia.",
      );
      const kind = data.kind,
        qty = number(data.qty, kind === "count" ? 0 : 1);
      let batch = item.lots.find((b) => b.id === data.batch);
      const note = field("note", kind === "in");
      if (kind === "in") {
        const lot = field("lot").toUpperCase(),
          expiry = field("expiry"),
          supplier = field("supplier"),
          buy = number(data.buy);
        check(
          /^\d{4}-\d\d-\d\d$/.test(expiry) &&
            Number.isFinite(Date.parse(expiry)) &&
            new Date(expiry).toISOString().startsWith(expiry) &&
            expiry > day,
          "Tanggal kedaluwarsa harus setelah hari ini.",
        );
        batch = item.lots.find((b) => b.lot === lot);
        if (batch)
          check(
            batch.expiry === expiry &&
              batch.buy === buy &&
              batch.supplier === supplier,
            "Batch sudah terdaftar dengan tanggal, pemasok atau harga beli berbeda.",
          );
        else {
          const row = {
            id: randomUUID(),
            drug: id,
            created: day,
            lot,
            expiry,
            supplier,
            buy,
          };
          db.batches.push(row);
          batch = { ...row, qty: 0 };
        }
      }
      check(batch, "Pilih batch yang sesuai.");
      check(
        kind !== "out" || batch.expiry > day,
        "Obat kedaluwarsa tidak bisa dikeluarkan untuk pemakaian.",
      );
      const delta =
        kind === "count" ? qty - batch.qty : kind === "in" ? qty : -qty;
      check(batch.qty + delta >= 0, "Jumlah melebihi saldo batch.");
      check(
        Number.isSafeInteger((batch.qty + delta) * batch.buy),
        "Nilai persediaan terlalu besar.",
      );
      const visit = kind === "out" && data.visit ? Number(data.visit) : null;
      if (
        visit !== null &&
        db.visits
          .find((v) => v.id === visit)
          ?.record?.drugs?.some((line) => line.drug === id)
      )
        throw Error(
          "Obat sudah tercatat dalam resep kunjungan. Ubah jumlah melalui Rekam Medis.",
        );
      if (visit !== null)
        check(
          db.visits.some((v) => v.id === visit && [2, 3].includes(v.status)),
          "Kunjungan tidak valid.",
        );
      db.moves.push({
        id: randomUUID(),
        date: day,
        at: new Date().toISOString(),
        kind,
        drug: id,
        batch: batch.id,
        delta,
        balance: batch.qty + delta,
        actor,
        note,
        visit,
      });
    }
  }
  db.log.unshift({ type, id: drug.id, actor, at: new Date().toISOString() });
}

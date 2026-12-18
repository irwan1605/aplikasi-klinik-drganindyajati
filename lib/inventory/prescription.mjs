import { balances } from "./stock.mjs";

export const drugCost = (lines) =>
  (lines || []).reduce((sum, line) => sum + line.qty * line.price, 0);
export function serviceCost(v) {
  return v?.serviceFee ?? (v?.fee ?? 0) - drugCost(v?.record?.drugs);
}
export function prescriptionText(record) {
  return [
    ...(record?.drugs || []).map(
      (d) =>
        d.name +
        " × " +
        d.qty +
        " " +
        d.unit +
        (d.instructions ? " · " + d.instructions : ""),
    ),
    record?.rx,
  ]
    .filter(Boolean)
    .join("\n");
}
export function totalFee(service, lines) {
  const total = service + drugCost(lines);
  if (
    !Number.isSafeInteger(service) ||
    service < 0 ||
    !Number.isSafeInteger(total) ||
    total < 0
  )
    throw Error("Periksa nominal biaya layanan dan obat.");
  return total;
}
// Plan all batch changes before mutating the visit or appending to the ledger.
export function planPrescription(db, v, requested, day) {
  const previous = v.record?.drugs || [];
  if (requested === undefined) return { lines: previous, moves: [] };
  if (!Array.isArray(requested) || requested.length > 100)
    throw Error("Daftar obat tidak valid.");
  const { items } = balances(db, day);
  const lines = [],
    moves = [],
    seen = new Set();
  const old = new Map(previous.map((line) => [line.drug, line]));
  const queue = (item, batch, delta) => {
    if (
      !batch ||
      !Number.isSafeInteger(batch.qty + delta) ||
      batch.qty + delta < 0
    )
      throw Error("Saldo batch tidak valid.");
    moves.push({
      drug: item.id,
      batch: batch.id,
      lot: batch.lot,
      delta,
      balance: batch.qty + delta,
      visit: v.id,
      date: day,
      kind: delta < 0 ? "out" : "correction",
      source: "prescription",
      note: (delta < 0 ? "Resep" : "Koreksi resep") + " #" + v.id,
    });
  };
  for (const entry of requested) {
    const { drug, qty, instructions = "" } = entry;
    if (seen.has(drug))
      throw Error("Gabungkan jumlah obat yang sama dalam satu baris.");
    seen.add(drug);
    if (
      !Number.isInteger(qty) ||
      qty < 1 ||
      qty > 999999999 ||
      typeof instructions !== "string" ||
      instructions.length > 500
    )
      throw Error("Periksa jumlah obat dan aturan pakai.");
  }
  for (const entry of [
    ...requested,
    ...previous
      .filter((line) => !seen.has(line.drug))
      .map((line) => ({ drug: line.drug, qty: 0 })),
  ]) {
    const { drug, qty } = entry,
      item = items.find((i) => i.id === drug),
      prior = old.get(drug);
    if (!item) throw Error("Obat tidak ditemukan. Perbarui halaman.");
    const diff = qty - (prior?.qty || 0);
    if (diff && v.paid)
      throw Error(
        "Tagihan sudah lunas. Buka kembali pembayaran sebelum mengubah jumlah obat.",
      );
    if (diff && item.archived)
      throw Error(
        "Aktifkan kembali obat " + item.name + " sebelum mengubah jumlah.",
      );
    const allocations = (prior?.allocations || []).map((a) => ({ ...a }));
    if (diff > 0) {
      if (
        db.moves?.some(
          (m) =>
            m.visit === v.id &&
            m.drug === drug &&
            m.kind === "out" &&
            m.source !== "prescription",
        )
      )
        throw Error(
          item.name +
            " sudah dicatat keluar secara manual untuk kunjungan ini. Periksa mutasi agar tidak dihitung ganda.",
        );
      if (diff > item.qty)
        throw Error(
          "Stok " +
            item.name +
            " tidak cukup. Tersedia " +
            item.qty +
            " " +
            item.unit +
            ".",
        );
      let remaining = diff;
      for (const b of item.usable) {
        if (!remaining) break;
        const take = Math.min(remaining, b.qty);
        queue(item, b, -take);
        allocations.push({ batch: b.id, lot: b.lot, qty: take });
        remaining -= take;
      }
    } else if (diff < 0) {
      let remaining = -diff;
      // Undo the latest allocations first, keeping the first batches unchanged.
      while (remaining) {
        const last = allocations.at(-1);
        if (!last || last.qty <= 0)
          throw Error("Rincian batch lama tidak lengkap.");
        const restore = Math.min(remaining, last.qty);
        const batch = item.lots.find((b) => b.id === last.batch);
        queue(item, batch, restore);
        batch.qty += restore;
        remaining -= restore;
        last.qty -= restore;
        if (!last.qty) allocations.pop();
      }
    }
    if (qty)
      lines.push({
        drug,
        code: prior?.code ?? item.code,
        name: prior?.name ?? item.name,
        unit: prior?.unit ?? item.unit,
        price: prior?.price ?? item.price,
        qty,
        instructions: (entry.instructions || "").trim(),
        allocations,
      });
  }
  totalFee(0, lines);
  return { lines, moves };
}

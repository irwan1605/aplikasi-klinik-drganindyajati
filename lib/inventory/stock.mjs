import { today } from "../clinic.mjs";
export const kinds = {
  in: "Masuk",
  out: "Keluar",
  count: "Opname",
  discard: "Pemusnahan",
  correction: "Koreksi resep",
};
export const nearDate = (day) =>
  new Date(Date.parse(day) + 30 * 86400000).toISOString().slice(0, 10);
export function balances(db, day = today()) {
  const totals = new Map();
  for (const m of db.moves || [])
    if (m.date <= day)
      totals.set(m.batch, (totals.get(m.batch) || 0) + m.delta);
  const near = nearDate(day);
  const batches = (db.batches || [])
    .filter((b) => b.created <= day)
    .map((b) => ({
      ...b,
      qty: totals.get(b.id) || 0,
      state:
        b.expiry <= day
          ? "Kedaluwarsa"
          : b.expiry <= near
            ? "≤ 30 hari"
            : "Aman",
    }))
    .sort((a, b) => a.expiry.localeCompare(b.expiry));
  const items = (db.medicines || [])
    .filter((i) => i.created <= day)
    .map((i) => {
      const lots = batches.filter((b) => b.drug === i.id);
      const usable = lots.filter((b) => b.expiry > day && b.qty > 0);
      const qty = usable.reduce((n, b) => n + b.qty, 0);
      return {
        ...i,
        lots,
        usable,
        qty,
        physical: lots.reduce((n, b) => n + b.qty, 0),
        value: lots.reduce((n, b) => n + b.buy * b.qty, 0),
        state: i.archived
          ? "Arsip"
          : !qty
            ? "Habis"
            : qty <= i.min
              ? "Menipis"
              : "Aman",
      };
    });
  return { items, batches };
}

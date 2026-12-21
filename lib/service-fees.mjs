import { poliOf } from "./masters.mjs";

// Keep the exact name and price charged, even after catalog edits or removal.
export function savedServices(record) {
  return record?.services ?? (record?.service ? [record.service] : []);
}
export const serviceSubtotal = (rows) =>
  rows.reduce((sum, row) => sum + row.price * (row.qty ?? 1), 0);

export function resolveServices(db, visit, data) {
  const previous = savedServices(visit.record);
  let ids = data.serviceIds;
  const quantities = data.serviceQuantities;
  if (
    quantities !== undefined &&
    (!Array.isArray(ids) ||
      !quantities ||
      typeof quantities !== "object" ||
      Array.isArray(quantities) ||
      Object.keys(quantities).length !== ids.length)
  )
    throw Error("Jumlah layanan tidak sesuai dengan pilihan.");
  if (ids === undefined) {
    if (data.serviceId === undefined) return previous;
    if (previous.length > 1)
      throw Error("Muat ulang halaman untuk mengedit beberapa layanan.");
    ids = data.serviceId === "" ? [] : [data.serviceId];
  }
  if (
    !Array.isArray(ids) ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => typeof id !== "string" || !id)
  )
    throw Error("Daftar layanan tidak valid atau berulang.");
  return ids.map((id) => {
    const prior = previous.find((s) => s.id === id);
    const qty = quantities === undefined ? (prior?.qty ?? 1) : quantities[id];
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 999)
      throw Error("Qty layanan harus berupa bilangan bulat 1–999.");
    if (prior && qty === (prior.qty ?? 1)) return prior;
    const row = db.services?.find(
      (s) => s.id === id && s.active && s.poli === poliOf(visit),
    );
    if (prior && qty < (prior.qty ?? 1)) return { ...prior, qty };
    if (!row)
      throw Error(
        "Layanan tidak aktif atau tidak sesuai dengan poli kunjungan.",
      );
    if (prior) return { ...prior, qty };
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      price: row.price,
      qty,
    };
  });
}

export const serviceSQL = `CREATE TABLE IF NOT EXISTS clinic_services (
 id INT PRIMARY KEY, payload JSON NOT NULL,
 master_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.id') STORED UNIQUE,
 code VARCHAR(40) GENERATED ALWAYS AS (payload->>'$.code') STORED UNIQUE,
 name VARCHAR(160) GENERATED ALWAYS AS (payload->>'$.name') STORED,
 poli VARCHAR(12) GENERATED ALWAYS AS (payload->>'$.poli') STORED,
 price BIGINT GENERATED ALWAYS AS (payload->>'$.price') STORED
)`;

import { poliOf } from "./masters.mjs";

// Keep the exact name and price charged, even after catalog edits or removal.
export function resolveService(db, visit, id) {
  const previous = visit.record?.service;
  if (id === undefined || (previous && id === previous.id)) return previous;
  if (id === "") return undefined;
  const row = db.services?.find(
    (s) => s.id === id && s.active && s.poli === poliOf(visit),
  );
  if (!row)
    throw Error("Layanan tidak aktif atau tidak sesuai dengan poli kunjungan.");
  return { id: row.id, code: row.code, name: row.name, price: row.price };
}

export const serviceSQL = `CREATE TABLE IF NOT EXISTS clinic_services (
 id INT PRIMARY KEY, payload JSON NOT NULL,
 master_id CHAR(36) GENERATED ALWAYS AS (payload->>'$.id') STORED UNIQUE,
 code VARCHAR(40) GENERATED ALWAYS AS (payload->>'$.code') STORED UNIQUE,
 name VARCHAR(160) GENERATED ALWAYS AS (payload->>'$.name') STORED,
 poli VARCHAR(12) GENERATED ALWAYS AS (payload->>'$.poli') STORED,
 price BIGINT GENERATED ALWAYS AS (payload->>'$.price') STORED
)`;

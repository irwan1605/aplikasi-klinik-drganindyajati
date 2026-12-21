import { teeth, conditions } from "./clinic.mjs";

export const historySQL = `CREATE TABLE IF NOT EXISTS odontogram_history (
  visit_id INT NOT NULL,
  owner_key CHAR(64) NOT NULL,
  payload JSON NOT NULL,
  updated_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (visit_id,owner_key)
) ENGINE=InnoDB`;

export function validateHistory(data, draft = false) {
  const check = (ok) => {
    if (!ok) throw Error("Riwayat odontogram tidak valid.");
  };
  const object = (x) => x && typeof x === "object" && !Array.isArray(x);
  function state(row, delta) {
    check(
      object(row) &&
        Object.keys(row).every((k) => ["chart", "notes"].includes(k)),
    );
    for (const key of ["chart", "notes"]) {
      if (delta && row[key] === undefined) continue;
      check(object(row[key]));
      for (const [id, val] of Object.entries(row[key])) {
        check(teeth.includes(Number(id)) && String(Number(id)) === id);
        if (delta && val === null) continue;
        check(
          key === "chart"
            ? conditions.includes(val)
            : typeof val === "string" && val.length <= 300,
        );
      }
    }
  }
  check(object(data) && Array.isArray(data.past) && Array.isArray(data.future));
  check(data.past.length + data.future.length <= 100);
  for (const step of [...data.past, ...data.future]) state(step, true);
  if (draft) state(data.current, false);
  return {
    past: data.past,
    future: data.future,
    ...(draft ? { current: data.current } : {}),
  };
}

export async function writeHistory(c, id, owner, data) {
  await c.execute(
    "INSERT INTO odontogram_history (visit_id,owner_key,payload) VALUES (?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)",
    [id, owner, JSON.stringify(data)],
  );
}

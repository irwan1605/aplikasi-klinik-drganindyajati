import { validateHours } from "./schedule.mjs";
export const poliOf = (v) =>
  v.poli ?? (v.doctor.startsWith("drg") ? "Gigi" : "Umum");
export const procedureCost = (lines = []) =>
  lines.reduce((sum, l) => sum + l.qty * l.price, 0);
function requireValue(ok, message) {
  if (!ok) throw Error(message);
}
export function saveMaster(db, type, id, data) {
  const doctor = type === "doctorSave",
    rows = doctor
      ? db.doctors
      : type === "serviceSave"
        ? (db.services ??= [])
        : db.procedures;
  const old = rows.find((r) => r.id === id);
  requireValue(!id || old, "Data tidak ditemukan.");
  function field(k, max = 160) {
    const value = data[k] ?? "";
    requireValue(
      typeof value === "string" && value.length <= max,
      "Periksa isian " + k,
    );
    return value.trim();
  }
  const name = field("name"),
    code = field("code", 40).toUpperCase(),
    poli = field("poli"),
    active = data.active;
  requireValue(
    name &&
      /^[A-Z0-9._-]+$/.test(code) &&
      ["Gigi", "Umum"].includes(poli) &&
      typeof active === "boolean",
    "Periksa nama, kode, poli dan status.",
  );
  const row = { code, name, poli, active };
  if (doctor) {
    Object.assign(row, {
      sip: field("sip"),
      phone: field("phone", 24),
      email: field("email"),
      schedule: field("schedule", 500),
      hours: validateHours(data.hours ?? old?.hours ?? []),
      specialty: field("specialty"),
    });
    requireValue(
      !row.phone || /^[+0-9 ()-]{6,24}$/.test(row.phone),
      "Nomor telepon tidak valid.",
    );
    requireValue(
      !row.email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email),
      "Email tidak valid.",
    );
  } else {
    const price = field("price", 15);
    requireValue(/^\d+$/.test(price), "Tarif harus berupa rupiah bulat.");
    Object.assign(row, {
      price: Number(price),
      category: field("category"),
      unit: field("unit", 40) || "kali",
    });
  }
  requireValue(
    !rows.some(
      (x) =>
        x !== old &&
        (x.code === code ||
          ((doctor || poli === x.poli) &&
            name.toLowerCase() === x.name.toLowerCase()) ||
          (row.sip && row.sip.toLowerCase() === x.sip?.toLowerCase())),
    ),
    "Kode, nama atau SIP sudah terdaftar.",
  );
  if (old && doctor) {
    const linked = db.visits.filter(
      (v) => v.doctorId === id || (!v.doctorId && v.doctor === old.name),
    );
    requireValue(
      !linked.length || old.poli === poli,
      "Poli dokter yang memiliki kunjungan tidak bisa diubah.",
    );
    for (const v of linked) {
      v.doctorId = id;
      v.poli = old.poli;
      if (v.status < 3) v.doctor = name;
    }
  }
  if (old) Object.assign(old, row);
  else {
    id = crypto.randomUUID();
    rows.push({ ...row, id });
  }
  return id;
}
export function planProcedures(db, v, input) {
  const previous = v.record?.procedures ?? [];
  if (input === undefined) return previous;
  requireValue(
    Array.isArray(input) && input.length <= 100,
    "Daftar tindakan tidak valid.",
  );
  const seen = new Set();
  const result = input.map(({ id, qty }) => {
    requireValue(
      !seen.has(id) && Number.isSafeInteger(qty) && qty > 0 && qty <= 999,
      "Tindakan ganda atau jumlah tidak valid.",
    );
    seen.add(id);
    const prior = previous.find((x) => x.id === id);
    const item = db.procedures.find(
      (x) => x.id === id && x.active && x.poli === poliOf(v),
    );
    requireValue(
      item || (prior && qty <= prior.qty),
      "Tindakan tidak aktif atau berbeda poli.",
    );
    const { code, name, price, unit } = prior ?? item;
    return { id, code, name, price, unit, qty };
  });
  requireValue(
    !v.paid ||
      (result.length === previous.length &&
        result.every((l) =>
          previous.some((p) => p.id === l.id && p.qty === l.qty),
        )),
    "Tindakan pada tagihan lunas terkunci.",
  );
  return result;
}

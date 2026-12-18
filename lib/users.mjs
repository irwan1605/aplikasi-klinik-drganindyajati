import { change } from "./clinic.mjs";
function ensure(ok, msg) {
  if (!ok) throw Error(msg);
}
export function listUsers(db) {
  return db.accounts.map(({ email, role, name, patient }) => ({
    email,
    role,
    patient,
    name:
      db.patients.find((p) => p.id === patient)?.name ||
      name ||
      email.split("@")[0],
  }));
}
export async function manageUser(
  db,
  actor,
  { type, id, data = {} },
  credentials,
  limit
) {
  const creating = type === "userAdd";
  const current = creating
    ? undefined
    : db.accounts.find((a) => a.email === id);
  if (!creating) ensure(current, "Akun tidak ditemukan.");
  const self = actor === current;
  const log = () =>
    db.log.unshift({ type, actor: actor.email, at: new Date().toISOString() });
  if (type === "userDelete") {
    ensure(!self, "Anda tidak dapat menghapus akun yang sedang digunakan.");
    db.accounts.splice(db.accounts.indexOf(current), 1);
    log();
    return { revoke: id };
  }
  const email = String(data.email || "")
      .trim()
      .toLowerCase(),
    role = data.role;
  ensure(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254,
    "Email tidak valid."
  );
  ensure(
    !db.accounts.some((a) => a !== current && a.email === email),
    "Email sudah digunakan."
  );
  ensure(["pasien", "superadmin"].includes(role), "Peran tidak valid.");
  ensure(
    !self || role === current.role,
    "Anda tidak bisa mengubah peran sendiri."
  );
  const changed = creating || role !== current.role;
  if (changed && role === "superadmin")
    ensure(
      db.accounts.filter((a) => a.role === "superadmin").length < limit,
      "Kuota 3 superadmin sudah penuh."
    );
  const password = data.password || "";
  const reset = changed || !!password;
  if (reset)
    ensure(
      typeof password === "string" &&
        password.trim() &&
        password.length >= 12 &&
        password.length <= 256,
      "Gunakan kata sandi minimal 12 karakter untuk akun baru atau perubahan peran."
    );
  const user = creating ? {} : current;
  let name = String(data.name || "").trim();
  if (role === "pasien") {
    const patient = changed ? Number(data.patient) : user.patient;
    if (patient) {
      const profile = db.patients.find((p) => p.id === patient);
      ensure(
        profile &&
          !db.accounts.some((a) => a !== user && a.patient === patient),
        "Profil pasien tidak tersedia."
      );
      if (!changed) {
        ensure(name && name.length <= 150, "Periksa nama lengkap.");
        profile.name = name;
      }
      user.patient = patient;
    } else {
      change(db, {
        type: "patient",
        data: {
          name,
          birth: data.birth,
          gender: data.gender,
          phone: data.phone,
          allergy: "",
        },
      });
      user.patient = db.patients.at(-1).id;
    }
    delete user.name;
  } else {
    ensure(name && name.length <= 150, "Periksa nama lengkap.");
    user.name = name;
    delete user.patient;
  }
  user.email = email;
  user.role = role;
  let recovery;
  if (reset) {
    const { fields, code } = await credentials(password);
    Object.assign(user, fields);
    recovery = code;
  }
  if (creating) db.accounts.push(user);
  log();
  return { recovery, revoke: !creating && (reset || email !== id) ? id : null };
}

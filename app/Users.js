import { useState } from "react";
import { Search, UserPlus, X, Eye, EyeOff } from "lucide-react";
import { RowActions } from "./RowActions";
import { today } from "../lib/clinic.mjs";
export default function UserList({ snap, open }) {
  const [q, search] = useState(""),
    [filter, select] = useState("");
  const users = snap.users.filter(
    (u) =>
      (!filter || u.role === filter) &&
      [u.email, u.name, u.patient]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="tools">
        <label className="search">
          <Search />
          <input
            value={q}
            placeholder="Cari nama atau email…"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter peran"
          value={filter}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Semua peran</option>
          <option value="pasien">Pasien</option>
          <option value="superadmin">Superadmin</option>
        </select>
        <button onClick={() => open({ kind: "user" })}>
          <UserPlus />
          Tambah pengguna
        </button>
      </div>
      <section className="schedule">
        <div className="row">
          <h2>Daftar pengguna ({users.length})</h2>
          <span className="badge c0">
            Superadmin {snap.adminCount}/{snap.adminLimit}
          </span>
        </div>
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Peran</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.email} onClick={() => open({ kind: "user", u })}>
                  <td data-label="Nama">
                    {u.name}
                    <small>
                      {u.email === snap.email
                        ? "Akun Anda"
                        : u.patient
                          ? "RM-" + u.patient
                          : ""}
                    </small>
                  </td>
                  <td data-label="Email">{u.email}</td>
                  <td data-label="Peran">
                    <span
                      className={
                        "capitalize badge " + (u.patient ? "c3" : "c2")
                      }
                    >
                      {u.role}
                    </span>
                  </td>
                  <td data-label="Aksi">
                    <RowActions
                      open={open}
                      edit={{ kind: "user", u }}
                      remove={
                        u.email !== snap.email && {
                          type: "userDelete",
                          id: u.email,
                          label: "akun " + u.email,
                        }
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!users.length && (
            <p className="p-6">Tidak ada pengguna yang cocok.</p>
          )}
        </div>
      </section>
    </>
  );
}
export function UserForm({ snap, modal, open, send, error, busy }) {
  const { u } = modal;
  const [role, select] = useState(u?.role || "pasien"),
    [profile, link] = useState(""),
    [visible, show] = useState(false),
    [message, warn] = useState("");
  const self = u?.email === snap.email,
    changed = role !== u?.role,
    patient = role === "pasien",
    pick = patient && changed;
  const unused = snap.db.patients.filter(
    (p) => !snap.users.some((a) => a.patient === p.id),
  );
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (data.password !== data.confirm)
      return warn("Konfirmasi kata sandi belum cocok.");
    warn("");
    delete data.confirm;
    send(u ? "userEdit" : "userAdd", u?.email, { ...data, role });
  }
  return (
    <div className="overlay">
      <section className="dialog" role="dialog" aria-label="Pengguna">
        <div className="row">
          <h2>{u ? "Edit" : "Tambah"} pengguna</h2>
          <button
            className="plain"
            disabled={busy}
            aria-label="Tutup"
            onClick={() => open(null)}
          >
            <X />
          </button>
        </div>
        <form onSubmit={submit}>
          <label>
            Peran
            <select
              value={role}
              disabled={self}
              onChange={(e) => {
                select(e.target.value);
                link("");
              }}
            >
              <option value="pasien">Pasien</option>
              <option
                value="superadmin"
                disabled={
                  snap.adminCount >= snap.adminLimit && u?.role !== "superadmin"
                }
              >
                Superadmin ({snap.adminCount}/{snap.adminLimit})
              </option>
            </select>
          </label>
          {u && changed && (
            <small>
              Perubahan peran memerlukan kata sandi baru dan mengakhiri sesi
              lama. Profil pasien terdahulu tetap tersimpan.
            </small>
          )}
          {pick && (
            <label>
              Profil pasien
              <select
                name="patient"
                value={profile}
                onChange={(e) => link(e.target.value)}
              >
                <option value="">Buat profil baru</option>
                {unused.map((p) => (
                  <option key={p.id} value={p.id}>
                    RM-{p.id} · {p.name} · {p.birth}
                  </option>
                ))}
              </select>
            </label>
          )}
          {pick && profile ? (
            <p>
              Pastikan identitas cocok. Akun ini dapat melihat seluruh riwayat
              profil yang dipilih.
            </p>
          ) : (
            <label>
              Nama lengkap
              <input
                name="name"
                required
                maxLength={150}
                defaultValue={u?.name}
              />
            </label>
          )}
          {pick && !profile && (
            <>
              <label>
                Tanggal lahir
                <input required type="date" name="birth" max={today()} />
              </label>
              <label>
                Jenis kelamin
                <select name="gender">
                  <option>Perempuan</option>
                  <option>Laki-laki</option>
                </select>
              </label>
              <label>
                Nomor telepon
                <input type="tel" name="phone" required />
              </label>
            </>
          )}
          <label>
            Email
            <input
              type="email"
              name="email"
              required
              defaultValue={u?.email}
              autoComplete="off"
            />
          </label>
          {!changed && (
            <small>
              Kosongkan kedua kolom kata sandi untuk mempertahankan kata sandi
              saat ini.
              {self
                ? " Mengubah email atau kata sandi mengharuskan Anda masuk kembali."
                : ""}
            </small>
          )}
          <label>
            Kata sandi baru
            <input
              type={visible ? "text" : "password"}
              name="password"
              required={changed}
              minLength={12}
              placeholder="Minimal 12 karakter"
              autoComplete="new-password"
            />
          </label>
          <label>
            Konfirmasi kata sandi
            <input
              type={visible ? "text" : "password"}
              name="confirm"
              required={changed}
              autoComplete="new-password"
            />
          </label>
          <button
            type="button"
            className="plain"
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
            {visible ? "Sembunyikan" : "Tampilkan"} kata sandi
          </button>
          {(message || error) && (
            <p role="alert" className="text-red-700">
              {message || error}
            </p>
          )}
          <button disabled={busy}>Simpan pengguna</button>
        </form>
      </section>
    </div>
  );
}
export function UserSaved({ modal, open }) {
  return (
    <div className="overlay">
      <section className="dialog">
        <h2>Akun disimpan</h2>
        {modal.recovery && (
          <>
            <p className="my-4">
              Kode pemulihan hanya ditampilkan sekali. Sampaikan kode ini secara
              pribadi kepada pemilik akun.
            </p>
            <code className="block select-all break-all bg-sky-50 p-3 mb-4">
              {modal.recovery}
            </code>
          </>
        )}
        {modal.signOut && <p>Masuk kembali dengan akun yang diperbarui.</p>}
        <button
          onClick={() =>
            modal.signOut ? window.location.reload() : open(null)
          }
        >
          Selesai
        </button>
      </section>
    </div>
  );
}

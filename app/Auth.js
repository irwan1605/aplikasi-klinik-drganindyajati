import Install from "./Install";
import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  ArrowRight,
  KeyRound,
  CalendarCheck,
  ClipboardList,
  CheckCircle2,
} from "lucide-react";
import { today } from "../lib/clinic.mjs";
function Password({ confirm, fresh }) {
  const [visible, toggle] = useState(false);
  const label = confirm
    ? "Konfirmasi kata sandi"
    : fresh
      ? "Kata sandi baru"
      : "Kata sandi";
  return (
    <label>
      {label}
      <span className="control">
        <LockKeyhole />
        <input
          required
          type={visible ? "text" : "password"}
          name={confirm ? "confirm" : "password"}
          minLength={fresh ? 12 : 1}
          maxLength={256}
          autoComplete={fresh ? "new-password" : "current-password"}
          placeholder={
            confirm
              ? "Ulangi kata sandi"
              : fresh
                ? "Minimal 12 karakter"
                : "Masukkan kata sandi"
          }
        />
        <button
          type="button"
          aria-label={
            (visible ? "Sembunyikan " : "Tampilkan ") + label.toLowerCase()
          }
          aria-pressed={visible}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}
export default function Auth({ reload }) {
  const [role, choose] = useState("pasien");
  const [available, setAvailable] = useState(false);
  const [mode, set] = useState("login"),
    [err, warn] = useState(""),
    [code, save] = useState(""),
    [email, remember] = useState(""),
    [busy, lock] = useState(false);
  const login = mode === "login",
    register = mode === "register";
  useEffect(() => {
    if (!register || code || busy) return;
    const controller = new AbortController();
    let pending = false;
    async function check() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const response = await fetch("/api/registration-options", {
          headers: { "X-Clinic": "1" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const allowed = (await response.json()).superadmin === true;
        if (controller.signal.aborted) return;
        setAvailable(allowed);
        if (!allowed && role === "superadmin") {
          choose("pasien");
          warn(
            "Kuota superadmin sudah penuh. Peran beralih ke Pasien. Belum ada data yang dikirim.",
          );
        }
      } catch {
        if (controller.signal.aborted) return;
        setAvailable(false);
        if (role === "superadmin") {
          choose("pasien");
          warn(
            "Kuota belum dapat diperiksa. Periksa kembali pilihan peran sebelum mendaftar.",
          );
        }
      } finally {
        pending = false;
      }
    }
    check();
    const timer = setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [register, code, busy, role]);
  function go(m) {
    setAvailable(false);
    choose("pasien");
    warn("");
    save("");
    set(m);
  }
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (!login && data.password !== data.confirm)
      return warn("Konfirmasi kata sandi belum cocok.");
    remember(data.email);
    warn("");
    lock(true);
    try {
      const r = await fetch("/api/" + mode, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Clinic": "1" },
        body: JSON.stringify(data),
      });
      if (!r.ok) {
        if (r.headers.get("X-Admin-Full") === "1") {
          choose("pasien");
          setAvailable(false);
          return warn(
            "Kuota superadmin sudah penuh. Akun belum dibuat. Peran beralih ke Pasien.",
          );
        }
        return warn(await r.text());
      }
      if (login) await reload();
      else save((await r.json()).code);
    } catch {
      warn("Tidak dapat terhubung ke klinik.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="auth">
      <div className="authBox">
        <div className="intro">
          <div className="eyebrow">KLINIK GIGI & UMUM</div>
          <h1>
            Sehat bersama,
            <br />
            senyum lebih cerah.
          </h1>
          <img src="/tooth.svg" alt="" />
          <div className="benefit">
            <CalendarCheck />
            Atur jadwal kunjungan
          </div>
          <div className="benefit">
            <ClipboardList />
            Lihat riwayat dan tagihan
          </div>
        </div>
        <div className="credentials">
          <img
            className="clinicLogo"
            src="/Logo.png"
            alt="Klinik Gigi Drg. Anindyajati"
          />
          {code ? (
            <div className="success">
              <CheckCircle2 />
              <h2>
                {register ? "Pendaftaran berhasil" : "Kata sandi diperbarui"}
              </h2>
              <p>
                Simpan kode pemulihan pribadi ini sekarang. Kode hanya
                ditampilkan sekali dan diperlukan jika Anda lupa kata sandi.
              </p>
              <code>{code}</code>
              <button className="primary" onClick={() => go("login")}>
                Sudah disimpan, masuk <ArrowRight />
              </button>
            </div>
          ) : (
            <>
              <h2>
                {login
                  ? "Selamat datang kembali"
                  : register
                    ? "Pendaftaran akun"
                    : "Lupa kata sandi?"}
              </h2>
              <p>
                {login
                  ? "Masuk ke akun pasien atau superadmin Anda."
                  : register
                    ? role === "pasien"
                      ? "Kelola janji, riwayat medis, dan tagihan pribadi."
                      : "Akses semua modul klinik. Maksimal 3 superadmin."
                    : "Masukkan email dan kode yang Anda simpan saat membuat akun atau mengatur ulang kata sandi."}
              </p>
              <form key={mode} onSubmit={submit}>
                {register && (
                  <>
                    <fieldset disabled={busy}>
                      <legend className="text-sm font-semibold mb-2">
                        Peran akun
                      </legend>
                      <div
                        className={
                          available
                            ? "grid grid-cols-2 gap-2"
                            : "grid grid-cols-1"
                        }
                      >
                        {(available
                          ? ["pasien", "superadmin"]
                          : ["pasien"]
                        ).map((value) => (
                          <label
                            key={value}
                            className={
                              "flex items-center justify-center gap-2 cursor-pointer rounded-xl border py-3 capitalize " +
                              (role === value
                                ? "border-sky-600 bg-sky-50 text-sky-800"
                                : "border-slate-200")
                            }
                          >
                            <input
                              style={{
                                width: 16,
                                minHeight: 16,
                                height: 16,
                                margin: 0,
                                padding: 0,
                              }}
                              type="radio"
                              name="role"
                              value={value}
                              checked={role === value}
                              onChange={() => {
                                choose(value);
                                warn("");
                              }}
                            />
                            {value}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <label>
                      Nama lengkap
                      <input
                        required
                        name="name"
                        autoComplete="name"
                        placeholder="Nama sesuai identitas"
                      />
                    </label>
                    {role === "pasien" && (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <label>
                            Tanggal lahir
                            <input
                              type="date"
                              required
                              name="birth"
                              max={today()}
                            />
                          </label>
                          <label>
                            Jenis kelamin
                            <select required name="gender" defaultValue="">
                              <option value="">Pilih</option>
                              <option>Perempuan</option>
                              <option>Laki-laki</option>
                            </select>
                          </label>
                        </div>
                        <label>
                          Nomor telepon
                          <input
                            type="tel"
                            required
                            name="phone"
                            placeholder="08xxxxxxxxxx"
                          />
                        </label>
                      </>
                    )}
                  </>
                )}
                <label>
                  Alamat email
                  <span className="control">
                    <Mail />
                    <input
                      name="email"
                      defaultValue={email}
                      type="email"
                      required
                      autoComplete="username"
                      placeholder="nama@email.com"
                    />
                  </span>
                </label>
                {mode === "reset" && (
                  <label>
                    Kode pemulihan
                    <span className="control">
                      <KeyRound />
                      <input
                        required
                        name="code"
                        placeholder="Masukkan kode pribadi"
                      />
                    </span>
                  </label>
                )}
                <Password fresh={!login} />
                {!login && <Password fresh confirm />}
                {login && (
                  <button
                    className="link forgot"
                    type="button"
                    onClick={() => go("reset")}
                  >
                    Lupa kata sandi?
                  </button>
                )}
                {err && (
                  <div role="alert" className="text-red-700">
                    {err}
                  </div>
                )}
                <button className="primary" disabled={busy}>
                  {busy
                    ? "Memproses…"
                    : login
                      ? "Masuk"
                      : register
                        ? "Daftar sebagai " + role
                        : "Atur ulang kata sandi"}{" "}
                  <ArrowRight />
                </button>
              </form>
              <div className="switch">
                {login
                  ? "Belum punya akun? "
                  : register
                    ? "Sudah punya akun? "
                    : ""}
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => go(login ? "register" : "login")}
                >
                  {login ? "Daftar sekarang" : "Kembali ke login"}
                </button>
              </div>
              {login && <Install />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import {
  Stethoscope,
  CalendarDays,
  RefreshCw,
  ChevronDown,
} from "lucide-react";

export default function PublicClinic({ check, busy, error }) {
  const [checked, setChecked] = useState(false);
  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-teal-50 px-5 py-10 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <img
          src="/Logo.png"
          width="175"
          className="mx-auto mix-blend-multiply"
          alt="Klinik Gigi Drg. Anindyajati"
        />
        <div className="text-center my-8">
          <h1 className="text-3xl font-bold tracking-tight text-sky-950">
            Klinik Gigi Drg. Anindyajati
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Informasi layanan dan panduan kunjungan pasien
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            [
              "Poli Gigi",
              "Pemeriksaan gigi dan mulut, perawatan gigi, serta kunjungan kontrol.",
              <img src="/tooth.svg" width="30" height="30" alt="" />,
            ],
            [
              "Poli Umum",
              "Konsultasi kesehatan, pemeriksaan umum, dan tindak lanjut bersama dokter.",
              <Stethoscope size={30} />,
            ],
          ].map(([title, description, icon]) => (
            <div
              key={title}
              className="rounded-2xl border border-sky-100 bg-white p-6 shadow-sm"
            >
              <div className="text-teal-700">{icon}</div>
              <h2 className="mt-3 text-lg font-semibold">{title}</h2>
              <p className="mt-2 text-slate-600">{description}</p>
            </div>
          ))}
        </div>
        <div className="my-5 rounded-2xl bg-sky-950 p-6 text-white">
          <h2 className="flex items-center gap-3 text-lg font-semibold">
            <CalendarDays />
            Portal pasien
          </h2>
          <p role="status" className="my-3 text-sky-100">
            {busy
              ? "Memeriksa ketersediaan layanan…"
              : error
                ? "Koneksi gagal. Periksa jaringan lalu coba lagi."
                : checked
                  ? "Layanan masih belum tersedia. Silakan coba lagi nanti."
                  : "Login, pendaftaran, dan janji temu online sementara belum tersedia."}
          </p>
          <button
            disabled={busy}
            onClick={() => {
              setChecked(true);
              check();
            }}
          >
            <RefreshCw size={16} />
            Periksa layanan online
          </button>
        </div>
        {[
          [
            "Bagaimana cara membuat janji?",
            "Saat portal aktif, masuk atau daftar sebagai pasien. Pilih Buat Janji, dokter, bulan, tanggal, dan jam praktik yang tersedia. Setelah menyimpan, periksa menu Janji Saya.",
          ],
          [
            "Apa yang perlu disiapkan?",
            "Siapkan identitas dan nomor rekam medis jika sudah terdaftar. Catat keluhan, alergi, dan obat yang sedang digunakan untuk disampaikan saat pemeriksaan.",
          ],
        ].map(([q, a]) => (
          <details key={q} className="border-b border-slate-200 py-4">
            <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
              {q}
              <ChevronDown size={16} />
            </summary>
            <p className="mt-3 text-slate-600">{a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

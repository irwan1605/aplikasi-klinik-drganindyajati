import { useState, useEffect } from "react";
import {
  jakarta,
  describe,
  minutes,
  clock,
  sameDoctor,
} from "../lib/schedule.mjs";
export default function Booking({ db, doctors, v, p, day }) {
  const today = jakarta().slice(0, 10);
  const original = doctors.find((d) => v && sameDoctor(v, d))?.name || "";
  const [doctor, choose] = useState(original),
    [patient, select] = useState(String(p?.id || ""));
  const [month, browse] = useState((v?.date || day || today).slice(0, 7));
  const [date, pick] = useState(v?.date || day || ""),
    [time, book] = useState(v?.time || "");
  const [result, set] = useState(null);
  const d = doctors.find((x) => x.name === doctor);
  const key = new URLSearchParams({
    patient,
    doctor,
    month,
    edit: v?.id || "",
  }).toString();
  useEffect(() => {
    if (!doctor || !patient || !month) return;
    let alive = true,
      seq = 0;
    async function load() {
      const id = ++seq;
      try {
        const r = await fetch("/api/slots?" + key, {
          headers: { "X-Clinic": "1" },
          cache: "no-store",
        });
        if (!r.ok) throw Error();
        const data = await r.json();
        if (alive && seq === id) set({ ...data, key });
      } catch {
        if (alive && seq === id) set({ key, error: true });
      }
    }
    load();
    const timer = setInterval(load, 20000);
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [key, doctor, patient, month]);
  const data = result?.key === key ? result : null;
  const dates = { ...data?.dates };
  if (
    v &&
    doctor === original &&
    patient === String(v.patient) &&
    v.date.startsWith(month)
  ) {
    dates[v.date] = [
      ...(dates[v.date] || []).filter((s) => s.time !== v.time),
      { time: v.time, duration: v.duration ?? 30 },
    ].sort((a, b) => a.time.localeCompare(b.time));
  }
  const options = dates[date] || [],
    slot = options.find((s) => s.time === time);
  function reset() {
    pick("");
    book("");
  }
  return (
    <>
      <label>
        Pasien
        <select
          name="patient"
          required
          value={patient}
          onChange={(e) => {
            select(e.target.value);
            reset();
          }}
        >
          <option value="">Pilih pasien</option>
          {db.patients.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · RM-{x.id}
            </option>
          ))}
        </select>
      </label>
      <label>
        Dokter dan poli
        <select
          required
          name="doctor"
          value={doctor}
          onChange={(e) => {
            choose(e.target.value);
            reset();
          }}
        >
          <option value="">Pilih dokter</option>
          {doctors.map((x) => (
            <option
              key={x.name}
              value={x.name}
              disabled={!x.hours?.length && x.name !== original}
            >
              {x.name} · {x.poli}
              {!x.hours?.length ? " · Belum ada jadwal" : ""}
            </option>
          ))}
        </select>
      </label>
      {!v && !doctors.some((x) => x.hours?.length) && (
        <p role="status">
          {db.procedures
            ? "Atur jadwal di Data Dokter → Edit → Tambah sesi sebelum membuat janji."
            : "Belum ada jadwal praktik. Silakan hubungi klinik."}
        </p>
      )}
      {d && (
        <small>
          {describe(d.hours || [])} {d.schedule}
        </small>
      )}
      <label>
        Bulan kunjungan
        <input
          type="month"
          required
          min={v?.date < today ? v.date.slice(0, 7) : today.slice(0, 7)}
          value={month}
          onChange={(e) => {
            browse(e.target.value);
            reset();
          }}
        />
      </label>
      {doctor && patient && (
        <p role="status">
          {!data
            ? "Memeriksa jadwal…"
            : data.error
              ? "Jadwal gagal dimuat. Muat ulang halaman."
              : !Object.keys(dates).length
                ? "Tidak ada slot pada bulan ini. Pilih bulan atau dokter lain."
                : time && !slot
                  ? "Jam tidak lagi tersedia. Silakan pilih ulang."
                  : "Pilih tanggal dan jam yang tersedia."}
        </p>
      )}
      <label>
        Tanggal praktik
        <select
          name="date"
          required
          value={dates[date] ? date : ""}
          onChange={(e) => {
            pick(e.target.value);
            book("");
          }}
        >
          <option value="">Pilih tanggal</option>
          {Object.keys(dates)
            .sort()
            .map((t) => (
              <option key={t} value={t}>
                {new Date(t + "T12:00Z").toLocaleDateString("id-ID", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  timeZone: "Asia/Jakarta",
                })}{" "}
                · {dates[t].length} slot
              </option>
            ))}
        </select>
      </label>
      <label>
        Jam praktik WIB
        <select
          name="time"
          required
          value={slot ? time : ""}
          onChange={(e) => book(e.target.value)}
        >
          <option value="">Pilih jam</option>
          {options.map((s) => (
            <option key={s.time} value={s.time}>
              {s.time} – {clock(minutes(s.time) + s.duration)} WIB
            </option>
          ))}
        </select>
      </label>
      <input type="hidden" name="duration" value={slot?.duration || ""} />
      <input type="hidden" name="slotRev" value={data?.rev ?? ""} />
    </>
  );
}

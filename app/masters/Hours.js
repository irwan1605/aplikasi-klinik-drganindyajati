import { useState } from "react";
import { days } from "../../lib/schedule.mjs";
export default function Hours({ item }) {
  const [hours, set] = useState(item.hours || []);
  const update = (i, key, value) =>
    set(hours.map((h, j) => (i === j ? { ...h, [key]: value } : h)));
  return (
    <div className="wide rxBox">
      <h3>Jadwal praktik mingguan · WIB</h3>
      <input type="hidden" name="hours" value={JSON.stringify(hours)} />
      <p>
        Tambahkan sesi terpisah untuk jeda istirahat. Hari tanpa sesi ditutup
        untuk janji baru.
      </p>
      {hours.map((h, i) => (
        <div
          key={i}
          className="grid grid-cols-2 gap-2 border-b border-slate-200 py-3"
        >
          <label>
            Hari
            <select
              value={h.day}
              onChange={(e) => update(i, "day", +e.target.value)}
            >
              {days.map((d, j) => (
                <option key={d} value={j}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label>
            Menit / pasien
            <input
              required
              type="number"
              min="5"
              max="480"
              value={h.duration || ""}
              onChange={(e) => update(i, "duration", +e.target.value)}
            />
          </label>
          {["start", "end"].map((k) => (
            <label key={k}>
              {k === "start" ? "Mulai" : "Selesai"}
              <input
                type="time"
                required
                value={h[k]}
                onChange={(e) => update(i, k, e.target.value)}
              />
            </label>
          ))}
          <button
            type="button"
            className="soft col-span-2"
            onClick={() => set(hours.filter((_, j) => j !== i))}
          >
            Hapus sesi
          </button>
        </div>
      ))}
      <button
        type="button"
        className="soft my-2"
        onClick={() =>
          set([
            ...hours,
            {
              day: hours.length ? (hours.at(-1).day + 1) % 7 : 1,
              start: "08:00",
              end: "12:00",
              duration: 30,
            },
          ])
        }
      >
        + Tambah sesi
      </button>
      <label>
        Catatan praktik
        <textarea
          name="schedule"
          maxLength={500}
          defaultValue={item.schedule}
        />
      </label>
    </div>
  );
}

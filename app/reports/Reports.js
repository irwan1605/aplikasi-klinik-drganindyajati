import { useState } from "react";
import {
  Activity,
  CalendarDays,
  ClipboardCheck,
  Users,
  RotateCcw,
} from "lucide-react";
import { today, money, stages } from "../../lib/clinic.mjs";
import { catalog, snapshots, report } from "../../lib/reports/catalog.mjs";
import DataGrid from "../shared/DataGrid";
export default function Reports({ db }) {
  const now = today(),
    month = now.slice(0, 8) + "01";
  const [name, pick] = useState("Kunjungan"),
    [start, from] = useState(month),
    [end, to] = useState(now),
    [filters, set] = useState({});
  const group = Object.keys(catalog).find((k) => catalog[k].includes(name)),
    snapshot = snapshots.includes(name);
  const { metrics, basis, ...table } = report(db, {
    name,
    start,
    end,
    ...filters,
  });
  const invalid = !end || (!snapshot && (!start || start > end));
  const choose = (n) => {
    pick(n);
    set({});
  };
  const range = (s, e) => {
    from(s);
    to(e);
  };
  function dropdown(title, key, options) {
    return (
      <label>
        {title}
        <select
          value={filters[key] || ""}
          onChange={(e) => set({ ...filters, [key]: e.target.value })}
        >
          <option value="">Semua</option>
          {options.map(([v, k]) => (
            <option key={v} value={v}>
              {k}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const caption = [
    basis,
    snapshot ? end : start + " — " + end,
    filters.doctor,
    filters.poli,
    filters.method,
    stages[filters.status],
    db.medicines.find((i) => i.id === filters.drug)?.name,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="modulePanel">
      <div className="moduleHead">
        <div>
          <h2>Laporan rawat jalan</h2>
          <p>
            Ringkasan sesuai periode dan filter. Pencarian hanya memengaruhi
            tabel, cetak, dan ekspor.
          </p>
        </div>
        <button
          className="soft"
          onClick={() => {
            set({});
            range(month, now);
          }}
        >
          <RotateCcw />
          Atur ulang
        </button>
      </div>
      <div className="moduleTabs mt-5">
        {Object.keys(catalog).map((k) => (
          <button
            key={k}
            className={k === group ? "" : "white"}
            onClick={() => choose(catalog[k][0])}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="reportFilters">
        <label>
          Jenis laporan
          <select value={name} onChange={(e) => choose(e.target.value)}>
            {catalog[group].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {!snapshot && (
          <label>
            Dari
            <input
              type="date"
              value={start}
              onChange={(e) => from(e.target.value)}
            />
          </label>
        )}
        <label>
          {snapshot ? "Saldo per" : "Sampai"}
          <input type="date" value={end} onChange={(e) => to(e.target.value)} />
        </label>
        {group === "Farmasi" ? (
          dropdown(
            "Obat",
            "drug",
            db.medicines.map((i) => [i.id, i.code + " · " + i.name]),
          )
        ) : (
          <>
            {dropdown("Poli", "poli", [
              ["Gigi", "Gigi"],
              ["Umum", "Umum"],
            ])}
            {dropdown(
              "Dokter",
              "doctor",
              Array.from(
                new Set([
                  ...db.doctors.map((d) => d.name),
                  ...db.visits.map((v) => v.doctor),
                ]),
              ).map((d) => [d, d]),
            )}
            {name === "Kunjungan" &&
              dropdown(
                "Status",
                "status",
                stages.map((s, i) => [i, s]),
              )}
            {["Penerimaan", "Metode pembayaran"].includes(name) &&
              dropdown(
                "Metode",
                "method",
                ["Tunai", "Transfer", "QRIS"].map((m) => [m, m]),
              )}
          </>
        )}
      </div>
      <div className="moduleTabs">
        <button className="soft" onClick={() => range(now, now)}>
          Hari ini
        </button>
        {!snapshot && (
          <>
            <button className="soft" onClick={() => range(month, now)}>
              Bulan ini
            </button>
            <button
              className="soft"
              onClick={() => range(now.slice(0, 4) + "-01-01", now)}
            >
              Tahun ini
            </button>
          </>
        )}
      </div>
      {invalid ? (
        <p role="alert">
          Lengkapi tanggal dan pastikan tanggal awal tidak melewati tanggal
          akhir.
        </p>
      ) : (
        <>
          <div className="stats moduleCards">
            {metrics.map(([label, n, rp], i) => {
              const Icon = [CalendarDays, ClipboardCheck, Activity, Users][i];
              return (
                <section key={label}>
                  <span className={"tile c" + i}>
                    <Icon />
                  </span>
                  <div>
                    <small>{label}</small>
                    <strong>{rp ? money(n) : n}</strong>
                  </div>
                </section>
              );
            })}
          </div>
          <DataGrid
            key={name + caption}
            title={name}
            subtitle={caption}
            {...table}
          />
        </>
      )}
    </div>
  );
}

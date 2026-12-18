import { useState } from "react";
import {
  Search,
  Download,
  Printer,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { money, today } from "../../lib/clinic.mjs";
function download(title, rows) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          let s = String(value ?? "");
          if (typeof value === "string" && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        })
        .join(";"),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" }),
  );
  a.download = title.replace(/[^a-z0-9]+/gi, "-") + "-" + today() + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function DataGrid({
  title,
  columns,
  rows,
  actions,
  subtitle = "",
  currency = [],
  totals = [],
  empty = "Tidak ada data yang sesuai.",
  filter,
  render,
}) {
  const [q, search] = useState(""),
    [sort, order] = useState([-1, 1]),
    [page, setPage] = useState(0),
    [size, limit] = useState(10);
  const list = rows.filter((row) =>
    row.join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  );
  const [index, direction] = sort;
  if (index >= 0)
    list.sort(
      (a, b) =>
        direction *
        String(a[index]).localeCompare(String(b[index]), "id", {
          numeric: true,
          sensitivity: "base",
        }),
    );
  const pages = Math.max(1, Math.ceil(list.length / size)),
    current = Math.min(page, pages - 1);
  const filtered = list.slice(current * size, current * size + size);
  const format = (v, i) =>
    v == null ? "—" : currency.includes(i) ? money(v) : v;
  const summary = columns.map((_, i) =>
    i === 0
      ? "Total"
      : totals.includes(i)
        ? list.reduce((n, r) => n + Number(r[i] || 0), 0)
        : null,
  );
  function table(print = false) {
    return (
      <table>
        <thead>
          <tr>
            {columns.map((col, i) => (
              <th key={col}>
                {print ? (
                  col
                ) : (
                  <button
                    type="button"
                    className="sorter"
                    onClick={() => {
                      order([i, index === i ? -direction : 1]);
                      setPage(0);
                    }}
                  >
                    {col}
                    {index === i ? (
                      direction === 1 ? (
                        " ↑"
                      ) : (
                        " ↓"
                      )
                    ) : (
                      <ArrowUpDown size={13} />
                    )}
                  </button>
                )}
              </th>
            ))}
            {actions && !print && <th>Aksi</th>}
          </tr>
        </thead>
        <tbody>
          {(print ? list : filtered).map((row, n) => (
            <tr key={n}>
              {row.map((v, i) => (
                <td key={i} data-label={columns[i]}>
                  {(!print && render?.(v, i, row)) || format(v, i)}
                </td>
              ))}
              {actions && !print && <td data-label="Aksi">{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
        {totals.length > 0 && list.length > 0 && (
          <tfoot>
            <tr>
              {summary.map((v, i) => (
                <td key={i} data-label={i ? columns[i] : ""}>
                  {v == null ? "" : format(v, i)}
                </td>
              ))}
              {actions && !print && <td />}
            </tr>
          </tfoot>
        )}
      </table>
    );
  }
  return (
    <section className="schedule dataGrid">
      <div className="gridHeader">
        <div>
          <h2>{title}</h2>
          <small>{subtitle}</small>
        </div>
        <div className="flex gap-2">
          <button
            className="soft"
            disabled={!list.length}
            onClick={() =>
              download(title, [
                columns,
                ...list,
                ...(totals.length ? [summary] : []),
              ])
            }
          >
            <Download />
            CSV
          </button>
          <button
            className="soft"
            disabled={!list.length}
            onClick={() => window.print()}
          >
            <Printer />
            Cetak
          </button>
        </div>
      </div>
      <div className="tools px-5">
        <label className="search">
          <Search />
          <input
            placeholder="Cari di tabel…"
            aria-label="Cari di tabel"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              setPage(0);
            }}
          />
        </label>
        {filter}
        <label className="compactSort">
          Urutkan
          <select
            value={index < 0 ? "" : index + ":" + direction}
            onChange={(e) => {
              order(
                e.target.value
                  ? e.target.value.split(":").map(Number)
                  : [-1, 1],
              );
              setPage(0);
            }}
          >
            <option value="">Urutan awal</option>
            {columns.flatMap((c, i) =>
              [1, -1].map((d) => (
                <option key={i + ":" + d} value={i + ":" + d}>
                  {c} {d === 1 ? "↑" : "↓"}
                </option>
              )),
            )}
          </select>
        </label>
        <small>{list.length} baris</small>
      </div>
      <div className="overflow-auto">{table()}</div>
      {!list.length && (
        <p className="p-8 text-center text-slate-500">{empty}</p>
      )}
      <div className="pager">
        <select
          aria-label="Jumlah baris"
          value={size}
          onChange={(e) => {
            limit(+e.target.value);
            setPage(0);
          }}
        >
          {[10, 25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} baris
            </option>
          ))}
        </select>
        <button
          aria-label="Sebelumnya"
          className="plain"
          disabled={!current}
          onClick={() => setPage(current - 1)}
        >
          <ChevronLeft />
        </button>
        {current + 1} / {pages}
        <button
          className="plain"
          aria-label="Berikutnya"
          disabled={current + 1 >= pages}
          onClick={() => setPage(current + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="printGrid">
        <b>Klinik Gigi Drg. Anindyajati</b>
        <h2>{title}</h2>
        <p>
          {subtitle} {q ? " · Pencarian " + q : ""}
        </p>
        {table(true)}
      </div>
    </section>
  );
}

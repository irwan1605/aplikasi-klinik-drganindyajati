import { useState } from "react";
import {
  Pill,
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Pencil,
  Plus,
  PackageOpen,
  TriangleAlert,
  CalendarClock,
} from "lucide-react";
import DataGrid from "../shared/DataGrid";
import DrugDialog from "./DrugDialog";
import { balances, kinds } from "../../lib/inventory/stock.mjs";
import { today } from "../../lib/clinic.mjs";
export default function Inventory({ db, modal, open, send, error, busy }) {
  const { items, batches } = balances(db);
  const [tab, set] = useState(0),
    [filter, select] = useState(""),
    [drug, pick] = useState("");
  const active = items.filter((i) => !i.archived);
  const find = (id) => items.find((i) => i.id === id);
  const names = ["Daftar obat", "Stok per batch", "Riwayat mutasi"];
  function go(n) {
    set(n);
    select("");
    pick("");
  }
  const filters = [
    ["Aman", "Menipis", "Habis", "Arsip"],
    ["Aman", "≤ 30 hari", "Kedaluwarsa"],
    Object.values(kinds),
  ][tab];
  const controls = (
    <>
      {tab > 0 && (
        <select
          aria-label="Pilih obat"
          value={drug}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Semua obat</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.code} · {i.name}
            </option>
          ))}
        </select>
      )}
      <select
        aria-label="Filter stok"
        value={filter}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">
          {tab === 2
            ? "Semua mutasi"
            : tab
              ? "Semua status"
              : "Semua obat aktif"}
        </option>
        {filters.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
    </>
  );
  const status = (v) => (
    <span
      className={
        "badge c" +
        (v === "Aman"
          ? 3
          : ["Habis", "Kedaluwarsa"].includes(v)
            ? 4
            : v === "Arsip"
              ? 2
              : 1)
      }
    >
      {v}
    </span>
  );
  function actions(row) {
    const item = items.find((i) => i.code === row[0]);
    return (
      <div className="flex gap-3">
        {!item.archived && (
          <>
            <button
              className="soft text-xs"
              onClick={() => open({ kind: "stockMove", item })}
            >
              <ArrowLeftRight />
              Mutasi
            </button>
            <button
              title="Edit"
              aria-label="Edit obat"
              className="plain"
              onClick={() => open({ kind: "drugEdit", item })}
            >
              <Pencil />
            </button>
          </>
        )}
        <button
          className="plain"
          title={item.archived ? "Aktifkan" : "Arsipkan"}
          aria-label={item.archived ? "Aktifkan" : "Arsipkan"}
          onClick={() => open({ kind: "drugArchive", item })}
        >
          {item.archived ? <ArchiveRestore /> : <Archive />}
        </button>
      </div>
    );
  }
  const rows =
    tab === 0
      ? items
          .filter((i) => (filter ? i.state === filter : !i.archived))
          .map((i) => [
            i.code,
            i.name,
            i.category,
            i.shelf,
            i.unit,
            i.qty,
            i.min,
            i.price,
            i.state,
          ])
      : tab === 1
        ? batches
            .filter(
              (b) =>
                (!drug || drug === b.drug) && (!filter || filter === b.state),
            )
            .map((b) => [
              find(b.drug).name,
              b.lot,
              b.expiry,
              b.supplier,
              b.qty,
              find(b.drug).unit,
              b.buy,
              b.state,
            ])
        : [...db.moves]
            .reverse()
            .filter(
              (m) =>
                (!drug || drug === m.drug) &&
                (!filter || kinds[m.kind] === filter),
            )
            .map((m) => [
              m.date +
                " " +
                new Date(m.at).toLocaleTimeString("id-ID", {
                  timeZone: "Asia/Jakarta",
                }),
              find(m.drug).name,
              batches.find((b) => b.id === m.batch)?.lot,
              kinds[m.kind],
              m.delta,
              m.balance,
              find(m.drug).unit,
              m.visit ? "#" + m.visit : "—",
              m.note,
              m.actor,
            ]);
  return (
    <div className="modulePanel">
      <div className="moduleHead">
        <div>
          <h2>Persediaan farmasi</h2>
          <p>
            Jumlah tersedia mengecualikan batch yang sudah mencapai tanggal
            kedaluwarsa.
          </p>
        </div>
        <button onClick={() => open({ kind: "drugAdd" })}>
          <Plus />
          Tambah obat
        </button>
      </div>
      <div className="stats moduleCards">
        {[Pill, TriangleAlert, PackageOpen, CalendarClock].map((Icon, i) => (
          <section key={i}>
            <span className={"tile c" + [0, 1, 4, 2][i]}>
              <Icon />
            </span>
            <div>
              <small>
                {
                  [
                    "Obat aktif",
                    "Stok menipis",
                    "Stok habis",
                    "Batch ≤ 30 hari / lewat",
                  ][i]
                }
              </small>
              <strong>
                {
                  [
                    active.length,
                    active.filter((x) => x.state === "Menipis").length,
                    active.filter((x) => !x.qty).length,
                    batches.filter((b) => b.qty && b.state !== "Aman").length,
                  ][i]
                }
              </strong>
            </div>
          </section>
        ))}
      </div>
      <div className="moduleTabs">
        {names.map((n, i) => (
          <button
            key={n}
            className={tab === i ? "" : "white"}
            onClick={() => go(i)}
          >
            {n}
          </button>
        ))}
      </div>
      <DataGrid
        key={tab}
        title={names[tab]}
        subtitle={
          today() +
          " · " +
          (find(drug)?.name || "Farmasi") +
          (filter ? " · " + filter : "")
        }
        filter={controls}
        currency={tab === 2 ? [] : [tab === 0 ? 7 : 6]}
        columns={
          [
            [
              "Kode",
              "Obat",
              "Kategori",
              "Rak",
              "Satuan",
              "Tersedia",
              "Minimum",
              "Harga jual",
              "Status",
            ],
            [
              "Obat",
              "Batch",
              "Kedaluwarsa",
              "Pemasok",
              "Fisik",
              "Satuan",
              "Harga beli",
              "Status",
            ],
            [
              "Waktu WIB",
              "Obat",
              "Batch",
              "Jenis",
              "Perubahan",
              "Saldo batch",
              "Satuan",
              "Kunjungan",
              "Catatan",
              "Petugas",
            ],
          ][tab]
        }
        rows={rows}
        actions={tab === 0 ? actions : null}
        render={(v, i) =>
          (tab === 0 && i === 8) || (tab === 1 && i === 7) ? status(v) : null
        }
        empty={
          !items.length
            ? "Belum ada obat. Pilih Tambah obat, lalu catat stok awal melalui Mutasi."
            : "Tidak ada data sesuai pilihan."
        }
      />
      {modal && <DrugDialog {...{ modal, open, db, send, error, busy }} />}
    </div>
  );
}

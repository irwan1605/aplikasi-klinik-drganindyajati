import { useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import DataGrid from "../shared/DataGrid";
import { money } from "../../lib/clinic.mjs";

export default function ServiceFees({ db, modal, open, send, error, busy }) {
  const [poli, setPoli] = useState("");
  const [status, setStatus] = useState("");
  const rows = db.services ?? [];
  const item = modal?.item ?? {};
  const remove = modal?.remove;
  return (
    <div className="modulePanel">
      <div className="moduleHead mb-4">
        <p>
          {rows.filter((s) => s.active).length} layanan aktif · {rows.length}{" "}
          terdaftar
        </p>
        <button onClick={() => open({})}>
          <Plus />
          Tambah Layanan
        </button>
      </div>
      <DataGrid
        title="Master Biaya Layanan"
        subtitle="Tarif per kunjungan di luar tindakan dan obat"
        columns={[
          "Kode",
          "Nama layanan",
          "Poli",
          "Kategori",
          "Tarif",
          "Status",
        ]}
        currency={[4]}
        empty={
          rows.length
            ? "Tidak ada layanan yang sesuai."
            : "Tambahkan layanan pertama untuk digunakan di rekam medis."
        }
        rows={rows
          .filter(
            (s) =>
              (!poli || s.poli === poli) &&
              (!status || String(s.active) === status),
          )
          .map((s) => [
            s.code,
            s.name,
            s.poli,
            s.category || "—",
            s.price,
            s.active ? "Aktif" : "Nonaktif",
          ])}
        filter={
          <>
            <select
              aria-label="Filter poli"
              value={poli}
              onChange={(e) => setPoli(e.target.value)}
            >
              <option value="">Semua poli</option>
              <option>Gigi</option>
              <option>Umum</option>
            </select>
            <select
              aria-label="Filter status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Semua status</option>
              <option value="true">Aktif</option>
              <option value="false">Nonaktif</option>
            </select>
          </>
        }
        actions={(row) => {
          const item = rows.find((s) => s.code === row[0]);
          return (
            <div className="rowActions">
              <button className="soft" onClick={() => open({ item })}>
                <Pencil /> Edit
              </button>
              <button
                className="soft text-red-700"
                onClick={() => open({ item, remove: true })}
              >
                <Trash2 /> Hapus
              </button>
            </div>
          );
        }}
      />
      {modal && (
        <div className="overlay">
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="service-title"
          >
            <div className="row">
              <h2 id="service-title">
                {remove ? "Hapus" : item.id ? "Edit" : "Tambah"} Biaya Layanan
              </h2>
              <button
                className="plain"
                aria-label="Tutup"
                onClick={() => open(null)}
              >
                <X />
              </button>
            </div>
            <form
              className="moduleForm"
              onSubmit={(e) => {
                e.preventDefault();
                if (remove) return send("serviceDelete", item.id, {});
                const data = Object.fromEntries(new FormData(e.currentTarget));
                send("serviceSave", item.id, {
                  ...data,
                  active: data.active === "true",
                });
              }}
            >
              {remove ? (
                <p className="wide">
                  Hapus layanan{" "}
                  <b>
                    {item.code} · {item.name}
                  </b>{" "}
                  ({money(item.price)}) dari master? Tagihan terdahulu tetap
                  tersimpan. Pilih status nonaktif melalui Edit jika layanan
                  akan digunakan kembali.
                </p>
              ) : (
                <>
                  <label>
                    Kode layanan
                    <input
                      name="code"
                      required
                      maxLength={40}
                      defaultValue={item.code}
                      placeholder="Contoh LG-001"
                    />
                  </label>
                  <label>
                    Nama layanan
                    <input
                      name="name"
                      required
                      maxLength={160}
                      defaultValue={item.name}
                      placeholder="Contoh Konsultasi dokter"
                    />
                  </label>
                  <label>
                    Poli
                    <select
                      name="poli"
                      defaultValue={item.poli || poli || "Gigi"}
                    >
                      <option>Gigi</option>
                      <option>Umum</option>
                    </select>
                  </label>
                  <label>
                    Kategori
                    <input
                      name="category"
                      maxLength={160}
                      defaultValue={item.category}
                      placeholder="Contoh Konsultasi"
                    />
                  </label>
                  <label>
                    Tarif per kunjungan (Rp)
                    <input
                      name="price"
                      type="number"
                      min="0"
                      max="999999999999999"
                      step="1"
                      required
                      defaultValue={item.price}
                    />
                  </label>
                  <label>
                    Status
                    <select
                      name="active"
                      defaultValue={String(item.active ?? true)}
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </label>
                  <small className="wide">
                    Perubahan tarif berlaku untuk pilihan baru. Tarif pada rekam
                    medis sebelumnya tetap tersimpan.
                  </small>
                </>
              )}
              {error && (
                <p className="wide text-red-600" role="alert">
                  {error}
                </p>
              )}
              <button className="wide" disabled={busy}>
                {remove ? "Ya, hapus layanan" : "Simpan layanan"}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

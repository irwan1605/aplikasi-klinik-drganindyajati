import { useState } from "react";
import { X } from "lucide-react";
import { today } from "../../lib/clinic.mjs";
import { kinds } from "../../lib/inventory/stock.mjs";
export default function DrugDialog({ modal, open, db, send, busy, error }) {
  const { item, kind } = modal;
  const [action, setAction] = useState(modal.action || "in");
  const [batch, select] = useState("");
  const [lot, setLot] = useState("");
  const receipt = item?.lots.find((b) => b.lot === lot.trim().toUpperCase());
  const options =
    item?.lots.filter(
      (b) =>
        action === "count" ||
        (b.qty > 0 && (action === "discard" || b.expiry > today())),
    ) || [];
  const selected = options.find((b) => b.id === batch) || options[0];
  function field(
    name,
    title,
    value = "",
    type = "text",
    required = true,
    readOnly = false,
  ) {
    return (
      <label>
        {title}
        <input
          name={name}
          type={type}
          defaultValue={value}
          required={required}
          maxLength={200}
          readOnly={readOnly}
          min={type === "number" ? 0 : undefined}
          max={type === "number" ? 999999999 : undefined}
        />
      </label>
    );
  }
  return (
    <div className="overlay">
      <section className="dialog" role="dialog" aria-label="Persediaan obat">
        <div className="row">
          <h2>
            {kind === "stockMove"
              ? "Mutasi stok"
              : kind === "drugAdd"
                ? "Tambah obat"
                : kind === "drugEdit"
                  ? "Edit obat"
                  : item.archived
                    ? "Aktifkan obat?"
                    : "Arsipkan obat?"}
          </h2>
          <button
            disabled={busy}
            className="plain"
            aria-label="Tutup"
            onClick={() => open(null)}
          >
            <X />
          </button>
        </div>
        {item && (
          <p className="notice mt-3">
            {item.code} · {item.name} · Stok fisik {item.physical} {item.unit}
          </p>
        )}
        <form
          className="moduleForm"
          onSubmit={(e) => {
            e.preventDefault();
            send(
              kind,
              item?.id,
              Object.fromEntries(new FormData(e.currentTarget)),
            );
          }}
        >
          {kind === "drugArchive" ? (
            <p className="wide">
              Riwayat mutasi dipertahankan. Obat arsip tidak dapat menerima
              transaksi sampai diaktifkan kembali.
            </p>
          ) : kind === "stockMove" ? (
            <>
              <label className="wide">
                Jenis transaksi
                <select
                  name="kind"
                  value={action}
                  onChange={(e) => {
                    setAction(e.target.value);
                    select("");
                  }}
                >
                  {Object.entries(kinds)
                    .filter(([k]) => k !== "correction")
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
              {action === "in" ? (
                <>
                  <label>
                    Nomor batch
                    <input
                      name="lot"
                      required
                      maxLength={100}
                      list="lots"
                      value={lot}
                      onChange={(e) => setLot(e.target.value)}
                    />
                    <datalist id="lots">
                      {item.lots.map((b) => (
                        <option key={b.id}>{b.lot}</option>
                      ))}
                    </datalist>
                  </label>
                  <div className="contents" key={receipt?.id || "new"}>
                    {field(
                      "expiry",
                      "Kedaluwarsa",
                      receipt?.expiry,
                      "date",
                      true,
                      !!receipt,
                    )}
                    {field(
                      "supplier",
                      "Pemasok",
                      receipt?.supplier,
                      "text",
                      true,
                      !!receipt,
                    )}
                    {field(
                      "buy",
                      "Harga beli per satuan (Rp)",
                      receipt?.buy,
                      "number",
                      true,
                      !!receipt,
                    )}
                  </div>
                </>
              ) : (
                <>
                  <label className="wide">
                    Batch{" "}
                    {action === "out"
                      ? "· kedaluwarsa terdekat lebih dahulu"
                      : ""}
                    <select
                      name="batch"
                      required
                      value={selected?.id || ""}
                      onChange={(e) => select(e.target.value)}
                    >
                      {!options.length && (
                        <option value="">Tidak ada batch yang sesuai</option>
                      )}
                      {options.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.lot} · {b.expiry} · saldo {b.qty} {item.unit}
                        </option>
                      ))}
                    </select>
                  </label>
                  {action === "out" && (
                    <label className="wide">
                      Kunjungan terkait (opsional)
                      <select name="visit">
                        <option value="">Tanpa kunjungan</option>
                        {db.visits
                          .filter((v) => [2, 3].includes(v.status))
                          .sort((a, b) => b.date.localeCompare(a.date))
                          .map((v) => (
                            <option key={v.id} value={v.id}>
                              #{v.id} · {v.date} ·{" "}
                              {
                                db.patients.find((p) => p.id === v.patient)
                                  ?.name
                              }{" "}
                              · {v.reason}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              <label key={action}>
                {action === "count" ? "Jumlah fisik hasil hitung" : "Jumlah"} (
                {item.unit})
                <input
                  type="number"
                  name="qty"
                  min={action === "count" ? 0 : 1}
                  max={
                    ["out", "discard"].includes(action)
                      ? selected?.qty
                      : 999999999
                  }
                  required
                />
              </label>
              {field(
                "note",
                action === "in"
                  ? "Referensi faktur (opsional)"
                  : "Keterangan / alasan",
                "",
                "text",
                action !== "in",
              )}
              <small className="wide">
                Mutasi dicatat permanen. Koreksi jumlah melalui opname per
                batch. Untuk obat pasien yang akan ditagihkan, gunakan resep di
                Rekam Medis. Mutasi manual tidak mengubah tagihan.
              </small>
            </>
          ) : (
            <>
              {field("code", "Kode obat", item?.code)}
              {field("name", "Nama dan kekuatan", item?.name)}
              {field("category", "Kategori", item?.category)}
              {field(
                "unit",
                "Satuan dasar",
                item?.unit,
                "text",
                true,
                !!item?.lots.length,
              )}
              {field("min", "Batas stok minimum", item?.min ?? 0, "number")}
              {field(
                "price",
                "Harga jual per satuan (Rp)",
                item?.price,
                "number",
              )}
              {field(
                "shelf",
                "Lokasi rak (opsional)",
                item?.shelf,
                "text",
                false,
              )}
              <small className="wide">
                Gunakan satuan yang sama untuk seluruh transaksi. Catat stok
                awal lewat Mutasi → Masuk.
              </small>
            </>
          )}
          {error && (
            <p role="alert" className="wide text-red-700">
              {error}
            </p>
          )}
          <button
            className="wide"
            disabled={
              busy || (kind === "stockMove" && action !== "in" && !selected)
            }
          >
            {busy
              ? "Menyimpan…"
              : kind === "drugArchive"
                ? item.archived
                  ? "Aktifkan"
                  : "Arsipkan"
                : kind === "stockMove"
                  ? "Simpan mutasi"
                  : "Simpan obat"}
          </button>
        </form>
      </section>
    </div>
  );
}

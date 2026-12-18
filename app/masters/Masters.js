import { useState } from "react";
import { Plus, X, Pencil } from "lucide-react";
import Hours from "./Hours";
import { describe } from "../../lib/schedule.mjs";
import DataGrid from "../shared/DataGrid";
export default function Masters({
  doctor,
  db,
  modal,
  open,
  send,
  error,
  busy,
}) {
  const [poli, filter] = useState(""),
    [status, set] = useState("");
  const rows = doctor ? db.doctors : db.procedures,
    title = doctor ? "Data Dokter" : "Master Tindakan & Tarif",
    label = doctor ? "Dokter" : "Tindakan";
  const item = modal?.item || {};
  const input = (key, text, type = "text", required = false, max = 160) => (
    <label>
      {text}
      <input
        name={key}
        type={type}
        required={required}
        maxLength={max}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? 1 : undefined}
        defaultValue={item[key] ?? ""}
      />
    </label>
  );
  return (
    <div className="modulePanel">
      <div className="moduleHead mb-4">
        <p>
          {rows.filter((x) => x.active).length} {label.toLowerCase()} aktif ·{" "}
          {rows.length} terdaftar
        </p>
        <button onClick={() => open({})}>
          <Plus />
          Tambah {label}
        </button>
      </div>
      <DataGrid
        title={title}
        columns={[
          "Kode",
          "Nama",
          "Poli",
          "Status",
          ...(doctor
            ? ["Spesialisasi", "SIP", "Jadwal praktik", "Telepon", "Email"]
            : ["Kategori", "Satuan", "Tarif"]),
        ]}
        currency={doctor ? [] : [6]}
        rows={rows
          .filter(
            (x) =>
              (!poli || x.poli === poli) &&
              (!status || status === String(x.active)),
          )
          .map((x) => [
            x.code,
            x.name,
            x.poli,
            x.active ? "Aktif" : "Nonaktif",
            ...(doctor
              ? [
                  x.specialty,
                  x.sip,
                  [describe(x.hours || []) || "Belum diatur", x.schedule]
                    .filter(Boolean)
                    .join(" · "),
                  x.phone,
                  x.email,
                ]
              : [x.category, x.unit, x.price]),
          ])}
        filter={
          <>
            <select
              aria-label="Poli"
              value={poli}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">Semua poli</option>
              <option>Gigi</option>
              <option>Umum</option>
            </select>
            <select
              aria-label="Status"
              value={status}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">Semua status</option>
              <option value="true">Aktif</option>
              <option value="false">Nonaktif</option>
            </select>
          </>
        }
        actions={(row) => (
          <button
            className="soft"
            onClick={() => open({ item: rows.find((x) => x.code === row[0]) })}
          >
            <Pencil />
            Edit
          </button>
        )}
      />
      {modal && (
        <div className="overlay">
          <section className="dialog">
            <div className="row">
              <h2>
                {item.id ? "Edit" : "Tambah"} {label}
              </h2>
              <button
                aria-label="Tutup"
                className="plain"
                onClick={() => open(null)}
              >
                <X />
              </button>
            </div>
            <form
              className="moduleForm"
              onSubmit={(e) => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.currentTarget));
                if (doctor) data.hours = JSON.parse(data.hours);
                send(doctor ? "doctorSave" : "procedureSave", item.id, {
                  ...data,
                  active: data.active === "true",
                });
              }}
            >
              {input("code", "Kode", "text", true, 40)}
              {input(
                "name",
                doctor ? "Nama dan gelar" : "Nama tindakan",
                "text",
                true,
              )}
              <label>
                Poli
                <select name="poli" defaultValue={item.poli || poli || "Gigi"}>
                  <option>Gigi</option>
                  <option>Umum</option>
                </select>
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
              {doctor ? (
                <>
                  {input("specialty", "Spesialisasi")}
                  {input("sip", "Nomor SIP")}
                  {input("phone", "Telepon", "tel", false, 24)}
                  {input("email", "Email", "email")}
                  <Hours item={item} />
                </>
              ) : (
                <>
                  {input("category", "Kategori")}
                  {input("unit", "Satuan (default kali)", "text", false, 40)}
                  {input("price", "Tarif per satuan (Rp)", "number", true)}
                </>
              )}
              <small className="wide">
                Status nonaktif menyembunyikan {label.toLowerCase()} dari
                pilihan baru. Riwayat tetap tersimpan.
              </small>
              {error && (
                <p role="alert" className="wide text-red-600">
                  {error}
                </p>
              )}
              <button className="wide" disabled={busy}>
                Simpan {label}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

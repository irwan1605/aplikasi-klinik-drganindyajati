import Booking from "./Booking";
import Procedures from "./masters/Procedures";
import { poliOf, procedureCost } from "../lib/masters.mjs";
import { useState } from "react";
import { X } from "lucide-react";
import Prescription, {
  BillLines,
  ServiceInput,
} from "./inventory/Prescription";
import {
  serviceCost,
  prescriptionText,
} from "../lib/inventory/prescription.mjs";
import { today, teeth, conditions, stages, money } from "../lib/clinic.mjs";
const soap = {
  s: "S · Keluhan dan riwayat",
  o: "O · Hasil pemeriksaan",
  a: "A · Asesmen / diagnosis",
  p: "P · Rencana dan tindakan",
  rx: "Catatan resep / obat luar (tanpa mutasi stok)",
};
export default function Dialog({ modal, db, open, send, error, busy }) {
  const { kind, v, p = db.patients.find((x) => x.id === v?.patient) } = modal;
  const [chart, setChart] = useState(v?.record?.chart ?? {});
  const [tooth, setTooth] = useState(11);
  const record = v?.record;
  const [lines, setLines] = useState(
    (record?.drugs || []).map(({ drug, qty, instructions }) => ({
      drug,
      qty,
      instructions,
    })),
  );
  const [procedures, setProcedures] = useState(record?.procedures || []);
  const doctors = db.doctors.filter(
    (d) =>
      d.active || (v?.doctorId ? v.doctorId === d.id : v?.doctor === d.name),
  );
  const [fee, setFee] = useState(
    String(serviceCost(v) - procedureCost(record?.procedures)),
  );
  function input(k, label, type = "text", value = "", options) {
    return (
      <label key={k}>
        {label}
        {options ? (
          <select name={k} defaultValue={value} required>
            {options.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        ) : type === "area" ? (
          <textarea name={k} defaultValue={value} required={k !== "rx"} />
        ) : (
          <input
            type={type}
            min={type === "number" ? 0 : undefined}
            max={k === "birth" ? today() : undefined}
            name={k}
            required={k !== "allergy"}
            defaultValue={value}
          />
        )}
      </label>
    );
  }
  const action = (type, title) => (
    <button type="button" disabled={busy} onClick={() => send(type, v.id)}>
      {title}
    </button>
  );
  return (
    <div className="overlay">
      <section className="dialog">
        <div className="row">
          <h2>
            {kind === "editVisit"
              ? "Edit kunjungan"
              : kind === "editRecord"
                ? "Edit rekam medis"
                : kind === "editBill"
                  ? "Kelola tagihan"
                  : kind === "patient"
                    ? p
                      ? "Edit pasien"
                      : "Pasien baru"
                    : kind === "visit"
                      ? "Buat janji temu"
                      : p.name}
          </h2>
          <button
            className="plain"
            onClick={() => open(null)}
            aria-label="Tutup"
          >
            <X />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.target));
            send(kind, v?.id || p?.id, {
              ...fields,
              ...(["record", "editRecord"].includes(kind)
                ? {
                    procedures: procedures.map(({ id, qty }) => ({ id, qty })),
                    drugs: lines,
                    confirmCorrection: fields.confirmCorrection === "on",
                  }
                : {}),
              chart,
            });
          }}
        >
          {kind === "patient" ? (
            <>
              {input("name", "Nama lengkap", "text", p?.name)}
              {input("birth", "Tanggal lahir", "date", p?.birth)}
              {input(
                "gender",
                "Jenis kelamin",
                "",
                p?.gender,
                ["Perempuan", "Laki-laki"].map((x) => [x, x]),
              )}
              {input("phone", "Nomor telepon", "tel", p?.phone)}
              {input("allergy", "Riwayat alergi", "text", p?.allergy)}
              {!p && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    style={{ width: "auto", margin: 0 }}
                    name="bookAfter"
                  />
                  Lanjut buat janji setelah pasien terdaftar
                </label>
              )}
            </>
          ) : kind === "visit" || kind === "editVisit" ? (
            <>
              <Booking {...{ db, doctors, v, p }} day={modal.day} />
              {input("reason", "Layanan / keluhan", "text", v?.reason)}
              {v?.status < 3 &&
                input(
                  "status",
                  "Status antrean",
                  "",
                  v.status,
                  stages.slice(0, 3).map((s, i) => [i, s]),
                )}
            </>
          ) : (
            <>
              <p>
                RM-{p.id} · {p.birth} · {p.gender}
                <br />
                Alergi — {p.allergy || "Belum diketahui"}
              </p>
              {kind === "history" ? (
                <>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => open({ kind: "patient", p })}
                    >
                      Edit pasien
                    </button>
                    <button
                      type="button"
                      onClick={() => open({ kind: "visit", p })}
                    >
                      Buat janji
                    </button>
                  </div>
                  <h3>Riwayat kunjungan</h3>
                  {db.visits
                    .filter((x) => x.patient === p.id)
                    .reverse()
                    .map((x) => (
                      <button
                        className="soft"
                        key={x.id}
                        type="button"
                        onClick={() => open({ kind: "detail", v: x })}
                      >
                        {x.date} · {x.reason} · {stages[x.status]}
                      </button>
                    ))}
                </>
              ) : (
                <>
                  <p>
                    {v.date} · {v.time} WIB · {v.doctor}
                    <br />
                    {v.reason} · {stages[v.status]}
                  </p>
                  {kind === "editBill" ? (
                    <>
                      <ServiceInput {...{ fee, setFee }} />
                      <BillLines visit={v} service={Number(fee)} total />
                      <label>
                        Status pembayaran
                        <select name="method" defaultValue={v.paid || ""}>
                          <option value="">Belum lunas</option>
                          <option>Tunai</option>
                          <option>Transfer</option>
                          <option>QRIS</option>
                        </select>
                      </label>
                      {input(
                        "paidOn",
                        "Tanggal pembayaran jika lunas",
                        "date",
                        v.paidOn || today(),
                      )}
                    </>
                  ) : kind === "record" || kind === "editRecord" ? (
                    <>
                      {Object.entries(soap).map(([k, title]) =>
                        input(k, title, "area", record?.[k]),
                      )}
                      {poliOf(v) === "Gigi" && (
                        <>
                          <h3>Odontogram FDI · permanen dan sulung</h3>
                          <div
                            className="toothScroll"
                            tabIndex={0}
                            aria-label="Diagram gigi, geser untuk melihat seluruh gigi"
                          >
                            <div>
                              {[
                                teeth.slice(0, 16),
                                teeth.slice(16, 32),
                                teeth.slice(32, 42),
                                teeth.slice(42),
                              ].map((row) => (
                                <div className="teeth" key={row[0]}>
                                  {row.map((n) => (
                                    <button
                                      type="button"
                                      title={chart[n]}
                                      key={n}
                                      className={
                                        tooth === n
                                          ? ""
                                          : chart[n]
                                            ? "marked"
                                            : "soft"
                                      }
                                      onClick={() => setTooth(n)}
                                    >
                                      {n}
                                    </button>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </div>
                          <label>
                            Gigi {tooth}
                            <select
                              value={chart[tooth] || conditions[0]}
                              onChange={(e) =>
                                setChart({ ...chart, [tooth]: e.target.value })
                              }
                            >
                              {conditions.map((c) => (
                                <option key={c}>{c}</option>
                              ))}
                            </select>
                          </label>
                          {Object.entries(chart)
                            .map(([n, c]) => n + " " + c)
                            .join(", ")}
                        </>
                      )}
                      <Procedures
                        db={db}
                        v={v}
                        items={procedures}
                        set={setProcedures}
                      />
                      <Prescription
                        procedures={procedures}
                        {...{ db, v, lines, setLines, fee, setFee }}
                      />
                    </>
                  ) : kind === "pay" ? (
                    <>
                      <BillLines visit={v} total />
                      {input(
                        "method",
                        "Metode pembayaran",
                        "",
                        "Tunai",
                        ["Tunai", "Transfer", "QRIS"].map((x) => [x, x]),
                      )}
                    </>
                  ) : (
                    <>
                      {v.status < 2 && (
                        <div className="flex gap-3">
                          {action(
                            "advance",
                            v.status ? "Mulai pemeriksaan" : "Masuk antrean",
                          )}
                          <button
                            type="button"
                            className="soft"
                            onClick={() =>
                              confirm("Batalkan kunjungan?") &&
                              send("cancel", v.id)
                            }
                          >
                            Batalkan janji
                          </button>
                        </div>
                      )}
                      {v.status === 2 && (
                        <button
                          type="button"
                          onClick={() => open({ kind: "record", v })}
                        >
                          Isi rekam medis
                        </button>
                      )}
                      {record && (
                        <>
                          {v.fee === undefined ? (
                            <button
                              type="button"
                              onClick={() => open({ kind: "editBill", v })}
                            >
                              Buat tagihan
                            </button>
                          ) : (
                            <>
                              <h2>
                                Klinik Gigi Drg. Anindyajati · Tagihan #{v.id}
                              </h2>
                              <p>
                                Total {money(v.fee)} ·{" "}
                                {v.paid
                                  ? "Lunas via " + v.paid + " · " + v.paidOn
                                  : "Belum lunas"}
                              </p>
                              <BillLines visit={v} />
                              {!v.paid && (
                                <button
                                  type="button"
                                  onClick={() => open({ kind: "pay", v })}
                                >
                                  Catat pembayaran
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => window.print()}
                              >
                                Cetak tagihan
                              </button>
                            </>
                          )}
                          <div className="clinical">
                            {Object.entries(soap).map(([k, title]) => (
                              <p key={k}>
                                <b>
                                  {k === "rx"
                                    ? "Resep dan aturan pakai"
                                    : title}
                                </b>
                                <br />
                                {(k === "rx"
                                  ? prescriptionText(record)
                                  : record[k]) || "—"}
                              </p>
                            ))}
                            {Object.entries(record.chart)
                              .map(([n, c]) => n + " " + c)
                              .join(", ")}
                          </div>
                        </>
                      )}
                      <button
                        type="button"
                        className="soft"
                        onClick={() => open({ kind: "history", p })}
                      >
                        Riwayat pasien
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
          {error && <p className="text-red-600">{error}</p>}
          {[
            "patient",
            "visit",
            "record",
            "pay",
            "editBill",
            "editVisit",
            "editRecord",
          ].includes(kind) && (
            <button disabled={busy}>
              {busy
                ? "Menyimpan…"
                : kind === "record"
                  ? "Simpan dan selesaikan pemeriksaan"
                  : kind === "pay"
                    ? "Konfirmasi lunas"
                    : "Simpan"}
            </button>
          )}
        </form>
      </section>
    </div>
  );
}

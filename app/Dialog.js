import { savedServices, serviceSubtotal } from "../lib/service-fees.mjs";
import Booking from "./Booking";
import { whatsappNumber } from "../lib/invoice.mjs";
import PrintInvoice from "./inventory/Invoice";
import Procedures from "./masters/Procedures";
import { poliOf, procedureCost } from "../lib/masters.mjs";
import { useState, useEffect } from "react";
import { packHistory, unpackHistory } from "../lib/odontogram-history.mjs";
import { X } from "lucide-react";
import Prescription, {
  BillLines,
  ServiceInput,
} from "./inventory/Prescription";
import {
  serviceCost,
  prescriptionText,
} from "../lib/inventory/prescription.mjs";
import Odontogram from "./Odontogram";
import { today, stages, money } from "../lib/clinic.mjs";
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
  const [notes, setNotes] = useState(v?.record?.notes ?? {});
  const dental =
    v &&
    poliOf(v) === "Gigi" &&
    ["record", "editRecord", "detail"].includes(kind);
  const [printDental, printMode] = useState(false);
  const [consent, setConsent] = useState(
    !!p?.invoiceConsent && p.invoiceConsent === whatsappNumber(p.phone),
  );
  const editingDental = dental && kind !== "detail";
  const historyUrl = editingDental && v.id ? "/api/odontogram/" + v.id : null;
  const [timeline, setTimeline] = useState({ past: [], future: [] });
  const [storage, setStorage] = useState(
    historyUrl ? null : { enabled: false },
  );
  const [dirty, setDirty] = useState(false);
  const [closing, setClosing] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [retry, loadAgain] = useState(0);
  useEffect(() => {
    if (!historyUrl) return;
    const controller = new AbortController();
    fetch(historyUrl, {
      headers: { "X-Clinic": "1" },
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (controller.signal.aborted) return;
        if (
          data.version !==
          JSON.stringify([v.patient, v.record?.updatedAt ?? null])
        ) {
          setHistoryError(
            "Rekam medis berubah. Muat ulang halaman sebelum mengedit.",
          );
          return;
        }
        const current = data.current ?? {
          chart: v.record?.chart ?? {},
          notes: v.record?.notes ?? {},
        };
        if (data.past) setTimeline(unpackHistory(data, current));
        setChart(current.chart);
        setNotes(current.notes);
        setStorage({
          enabled: data.enabled,
          version: data.version,
          draft: data.draft,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setHistoryError(
            "Riwayat tidak dapat dimuat. Coba lagi sebelum menyimpan.",
          );
      });
    return () => controller.abort();
  }, [historyUrl, retry]);
  async function closeDialog() {
    if (!dirty || !storage?.enabled) return open(null);
    setClosing(true);
    try {
      const current = { notes, chart };
      const r = await fetch(historyUrl, {
        method: "POST",
        headers: { "X-Clinic": "1", "Content-Type": "application/json" },
        body: JSON.stringify({
          current,
          version: storage.version,
          ...packHistory(timeline, current),
        }),
      });
      if (!r.ok) throw Error();
      open(null);
    } catch {
      setHistoryError(
        "Draf odontogram belum tersimpan. Coba tutup kembali atau simpan rekam medis.",
      );
      setClosing(false);
    }
  }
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
  const [manualFee, setFee] = useState(
    savedServices(record).length
      ? "0"
      : String(serviceCost(v) - procedureCost(record?.procedures)),
  );
  const [services, setServices] = useState(savedServices(record));
  const fee = services.length ? String(serviceSubtotal(services)) : manualFee;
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
      <section
        role="dialog"
        aria-modal="true"
        className={
          "dialog" +
          (dental ? " dental" : "") +
          (printDental ? " printDental" : "")
        }
      >
        <div className="row">
          <h2>
            {kind === "archiveStart"
              ? "Catat pemeriksaan lama"
              : kind === "editVisit"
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
            onClick={closeDialog}
            disabled={busy || closing}
            aria-label="Tutup"
          >
            <X />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!storage || closing || busy) return;
            const fields = Object.fromEntries(new FormData(e.target));
            if (kind === "archiveStart") {
              const d = db.doctors.find((x) => x.id === fields.doctorId);
              open({
                kind: "record",
                archive: fields,
                v: {
                  patient: Number(fields.patient),
                  doctor: d.name,
                  doctorId: d.id,
                  poli: d.poli,
                  date: fields.examDate,
                  time: fields.time,
                  reason: fields.reason,
                  status: 2,
                  archivedRecord: true,
                },
              });
              return;
            }
            send(
              modal.archive ? "archiveRecord" : kind,
              modal.archive ? undefined : v?.id || p?.id,
              {
                ...modal.archive,
                notes,
                ...fields,
                ...(kind === "editBill" ||
                (!v?.archivedRecord &&
                  ["record", "editRecord"].includes(kind) &&
                  !v?.paid)
                  ? {
                      serviceIds: services.map((s) => s.id),
                      serviceQuantities: Object.fromEntries(
                        services.map((s) => [s.id, Number(s.qty ?? 1)]),
                      ),
                    }
                  : {}),
                ...(["record", "editRecord"].includes(kind)
                  ? {
                      procedures: procedures.map(({ id, qty }) => ({
                        id,
                        qty,
                      })),
                      drugs: lines,
                      confirmCorrection: fields.confirmCorrection === "on",
                    }
                  : {}),
                chart,
                ...(editingDental
                  ? { history: packHistory(timeline, { notes, chart }) }
                  : {}),
              },
            );
          }}
        >
          {kind === "archiveStart" ? (
            <>
              <p>
                Masukkan kunjungan terdahulu tanpa membuat janji, mutasi stok
                atau tagihan otomatis.
              </p>
              {input("patient", "Pasien", "", "", [
                ["", "Pilih pasien"],
                ...db.patients.map((x) => [x.id, x.name + " · RM-" + x.id]),
              ])}
              {input("doctorId", "Dokter dan poli", "", "", [
                ["", "Pilih dokter"],
                ...db.doctors.map((d) => [d.id, d.name + " · " + d.poli]),
              ])}
              <label>
                Tanggal pemeriksaan
                <input
                  type="date"
                  name="examDate"
                  max={today()}
                  defaultValue={
                    modal.day && modal.day <= today() ? modal.day : today()
                  }
                  required
                />
              </label>
              {input("time", "Jam pemeriksaan WIB", "time")}
              {input("reason", "Layanan / keluhan")}
              <button>Lanjut isi rekam medis</button>
            </>
          ) : kind === "patient" ? (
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
              <label>
                Nomor telepon
                <input
                  name="phone"
                  type="tel"
                  required
                  defaultValue={p?.phone}
                  onChange={() => setConsent(false)}
                />
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="invoiceConsent"
                  style={{ width: "auto", margin: 0 }}
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                Nomor sudah diverifikasi dan pasien menyetujui pengiriman PDF
                tagihan berisi rincian layanan, tindakan, dan obat melalui
                WhatsApp.
              </label>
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
                        {x.record?.examDate ?? x.date} · {x.reason} ·{" "}
                        {stages[x.status]}
                      </button>
                    ))}
                </>
              ) : (
                <>
                  <p>
                    {v.archivedRecord ? "Arsip" : "Kunjungan"} · {v.date} ·{" "}
                    {v.time} WIB · {v.doctor}
                    <br />
                    {v.reason} · {stages[v.status]}
                  </p>
                  {kind === "editBill" ? (
                    <>
                      <ServiceInput
                        {...{ db, v, fee, setFee, services, setServices }}
                      />
                      <BillLines
                        visit={v}
                        service={Number(fee)}
                        services={services}
                        total
                      />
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
                      <label>
                        Tanggal pemeriksaan
                        <input
                          type="date"
                          required
                          name="examDate"
                          min={p.birth}
                          max={today()}
                          defaultValue={
                            record?.examDate ??
                            (v.date > today() ? today() : v.date)
                          }
                        />
                      </label>
                      <small>
                        Tanggal pemeriksaan dapat dimundurkan. Waktu pencatatan
                        tetap tersimpan otomatis.
                      </small>
                      {Object.entries(soap).map(([k, title]) =>
                        input(k, title, "area", record?.[k]),
                      )}
                      {dental && (
                        <>
                          {historyError && (
                            <div role="alert">
                              {historyError}
                              {!storage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setHistoryError("");
                                    loadAgain((x) => x + 1);
                                  }}
                                >
                                  Coba lagi
                                </button>
                              )}
                            </div>
                          )}
                          {!storage ? (
                            !historyError && (
                              <small>Memuat riwayat odontogram…</small>
                            )
                          ) : (
                            <fieldset
                              disabled={busy || closing}
                              style={{ minWidth: 0 }}
                            >
                              <small>
                                {closing
                                  ? "Menyimpan draf…"
                                  : storage.draft
                                    ? "Draf odontogram pribadi dipulihkan. Simpan rekam medis untuk menerapkan perubahan."
                                    : storage.enabled
                                      ? "Tutup menyimpan draf odontogram pribadi. Simpan rekam medis untuk memperbarui data resmi."
                                      : modal.archive
                                        ? "Riwayat disimpan saat arsip dibuat."
                                        : "Riwayat hanya tersedia selama formulir terbuka."}
                              </small>
                              <Odontogram
                                {...{ chart, notes, setNotes, setChart }}
                                savedHistory={timeline}
                                onHistory={(next) => {
                                  setTimeline(next);
                                  setDirty(true);
                                }}
                              />
                            </fieldset>
                          )}
                        </>
                      )}
                      {v.archivedRecord ? (
                        <p>
                          Catatan arsip tidak memotong stok atau membuat tagihan
                          otomatis.
                        </p>
                      ) : (
                        <>
                          {" "}
                          <Procedures
                            db={db}
                            v={v}
                            items={procedures}
                            set={setProcedures}
                          />
                          <Prescription
                            procedures={procedures}
                            {...{
                              db,
                              v,
                              lines,
                              setLines,
                              fee,
                              setFee,
                              services,
                              setServices,
                            }}
                          />
                        </>
                      )}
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
                              <PrintInvoice visit={v} patient={p} />
                            </>
                          )}
                          <div className="clinical">
                            {dental && (
                              <div className="rmLetterhead">
                                <img src="/Logo.png" alt="Logo klinik" />
                                <div>
                                  <strong>Klinik Gigi Drg. Anindyajati</strong>
                                  Rekam Medis dan Odontogram
                                </div>
                              </div>
                            )}
                            <div className="dentalHeading">
                              <h3>
                                Rekam medis · {p.name} · RM-{p.id}
                              </h3>
                              <p>
                                Pemeriksaan {record.examDate ?? v.date} ·{" "}
                                {v.doctor}
                              </p>
                              {record.recordedAt && (
                                <small>
                                  Dicatat{" "}
                                  {new Date(record.recordedAt).toLocaleString(
                                    "id-ID",
                                    { timeZone: "Asia/Jakarta" },
                                  )}{" "}
                                  WIB
                                </small>
                              )}
                            </div>
                            {Object.entries(soap).map(([k, title]) => (
                              <p key={k}>
                                <b>
                                  {k === "rx"
                                    ? "Resep dan aturan pakai"
                                    : title}
                                </b>
                                <br />
                                <span>
                                  {(k === "rx"
                                    ? prescriptionText(record)
                                    : record[k]) || "—"}
                                </span>
                              </p>
                            ))}
                            {dental && (
                              <>
                                <Odontogram
                                  chart={record.chart}
                                  notes={record.notes}
                                />
                                <div className="rmSignatures">
                                  <div>
                                    Nama pasien<strong>{p.name}</strong>
                                  </div>
                                  <div>
                                    Tanda tangan dokter
                                    <strong>{v.doctor}</strong>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="soft"
                                  onClick={async (event) => {
                                    const logo = event.currentTarget
                                      .closest(".clinical")
                                      .querySelector(".rmLetterhead img");
                                    await logo.decode().catch(() => {});
                                    printMode(true);
                                    requestAnimationFrame(() =>
                                      requestAnimationFrame(() => {
                                        window.print();
                                        printMode(false);
                                      }),
                                    );
                                  }}
                                >
                                  Cetak odontogram
                                </button>
                              </>
                            )}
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
            <button disabled={busy || !storage || closing}>
              {busy
                ? "Menyimpan…"
                : kind === "record"
                  ? modal.archive
                    ? "Simpan arsip rekam medis"
                    : "Simpan dan selesaikan pemeriksaan"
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

import Notifications from "./Notifications";
import Odontogram from "./Odontogram";
import { poliOf } from "../lib/masters.mjs";
import Install from "./Install";
import { useState } from "react";
import { LogOut, CalendarPlus } from "lucide-react";
import { stages, money, today } from "../lib/clinic.mjs";
import Dialog from "./Dialog";
import { BillLines } from "./inventory/Prescription";
import PrintInvoice from "./inventory/Invoice";
import { prescriptionText } from "../lib/inventory/prescription.mjs";
export default function Patient({ snap, request, error, busy, modal, open }) {
  const [tab, select] = useState(0);
  const { db } = snap,
    p = db.patients[0];
  const visits = db.visits
    .filter((v) => !tab || (v.record && (tab !== 2 || v.fee !== undefined)))
    .sort(
      (a, b) =>
        (tab === 1 ? (b.record.examDate ?? b.date) : b.date).localeCompare(
          tab === 1 ? (a.record.examDate ?? a.date) : a.date,
        ) || b.time.localeCompare(a.time),
    );
  return (
    <div className="portal">
      <header className="row">
        <img width="105" src="/Logo.png" alt="Klinik Gigi Drg. Anindyajati" />
        <Install />
        <Notifications snap={snap} />
        <button className="plain" onClick={() => request("logout", {})}>
          <LogOut />
          Keluar
        </button>
      </header>
      <article>
        <div className="hero">
          <h1>Halo, {p.name}!</h1>
          <p>
            Pasien · RM-{p.id} · {snap.email}
          </p>
          <button onClick={() => open({ kind: "visit", p, day: today() })}>
            <CalendarPlus />
            Buat janji
          </button>
        </div>
        <div className="tools my-5">
          {["Janji saya", "Riwayat medis", "Tagihan saya", "Profil saya"].map(
            (t, i) => (
              <button
                key={i}
                className={tab === i ? "" : "white"}
                onClick={() => select(i)}
              >
                {t}
              </button>
            ),
          )}
        </div>
        {tab === 3 ? (
          <section>
            <h2>{p.name}</h2>
            <p>
              {p.gender} · {p.birth} · {p.phone}
            </p>
            <p>Alergi — {p.allergy || "Belum dicatat"}</p>
          </section>
        ) : !visits.length ? (
          <section>Belum ada data.</section>
        ) : (
          visits.map((v) => (
            <section className="mb-3" key={v.id}>
              <h2>{v.reason}</h2>
              <p>
                {tab === 1 ? (v.record.examDate ?? v.date) : v.date} · {v.time}{" "}
                WIB · {v.doctor}
              </p>
              {tab === 0 ? (
                <span className={"inline-block mt-2 badge c" + v.status}>
                  {stages[v.status]}
                </span>
              ) : tab === 1 ? (
                <div className="whitespace-pre-wrap">
                  {Object.entries({
                    s: "Keluhan",
                    o: "Pemeriksaan",
                    a: "Asesmen",
                    p: "Tindakan",
                    rx: "Resep",
                  }).map(([k, t]) => (
                    <p key={k}>
                      <b>{t}</b> —{" "}
                      {(k === "rx"
                        ? prescriptionText(v.record)
                        : v.record[k]) || "—"}
                    </p>
                  ))}
                  {v.record.procedures?.map((x) => (
                    <p key={x.id}>
                      {x.name} · {x.qty} {x.unit}
                    </p>
                  ))}
                  {poliOf(v) === "Gigi" && (
                    <Odontogram chart={v.record.chart} notes={v.record.notes} />
                  )}
                </div>
              ) : (
                <>
                  <BillLines visit={v} />
                  <b>
                    {money(v.fee)} ·{" "}
                    {v.paid ? "Lunas via " + v.paid : "Belum lunas"}
                  </b>
                  <div className="mt-3">
                    <PrintInvoice visit={v} patient={p} />
                  </div>
                </>
              )}
            </section>
          ))
        )}
        {error && !modal && <p>{error}</p>}
      </article>
      {modal && (
        <Dialog
          {...{ modal, db, open, error, busy }}
          send={(type, id, data) =>
            request("change", {
              type,
              data,
              rev: data.slotRev ? Number(data.slotRev) : snap.rev,
            })
          }
        />
      )}
    </div>
  );
}

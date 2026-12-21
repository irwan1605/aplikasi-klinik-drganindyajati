"use client";
import Notifications, { stopPush } from "./Notifications";
import Install from "./Install";
import PublicClinic from "./PublicClinic";
import Auth from "./Auth";
import { drugCost } from "../lib/inventory/prescription.mjs";
import UserList, { UserForm, UserSaved } from "./Users";
import { RowActions, VisitActions, ConfirmDelete } from "./RowActions";
import Masters from "./masters/Masters";
import ServiceFees from "./masters/ServiceFees";
import { UsersRound, Pill, ClipboardList } from "lucide-react";
import Inventory from "./inventory/Inventory";
import Reports from "./reports/Reports";

import Patient from "./Patient";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ListOrdered,
  ClipboardPlus,
  Wallet,
  ChartNoAxesCombined,
  Plus,
  Search,
  ArrowRight,
  ChevronRight,
  Clock3,
  CheckCheck,
  Activity,
  Menu,
  X,
  LogOut,
  CalendarPlus,
  Stethoscope,
  ReceiptText,
} from "lucide-react";
import { today, money, stages } from "../lib/clinic.mjs";
import Dialog from "./Dialog";
let titles = [
  "Dashboard",
  "Data Pasien",
  "Janji Temu",
  "Antrean",
  "Rekam Medis",
  "Pembayaran",
  "Laporan",
  "Manajemen Pengguna",
  "Stok Obat",
  "Data Dokter",
  "Tindakan & Tarif",
  "Master Biaya Layanan",
];
const dateLabel = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
export default function Page() {
  const [snap, set] = useState(),
    [page, select] = useState(0),
    [day, date] = useState(""),
    [q, search] = useState(""),
    [modal, show] = useState(),
    [error, warn] = useState(""),
    [busy, lock] = useState(false),
    [menu, toggle] = useState(false),
    [filter, filterBy] = useState("");
  function open(m) {
    show(m);
    warn("");
  }
  function go(i) {
    select(i);
    search("");
    date([2, 3, 6].includes(i) ? today() : "");
    toggle(false);
    filterBy("");
  }
  async function request(path = "", data) {
    lock(true);
    warn("");
    try {
      if (!path) {
        const status = await fetch("/api/status", {
          headers: { "X-Clinic": "1" },
          cache: "no-store",
        });
        if (!status.ok || !(await status.json()).ready) {
          set({ offline: true });
          show(null);
          return;
        }
      }
      if (path === "logout") await stopPush().catch(() => {});
      let r = await fetch("/api/" + path, {
        headers: { "X-Clinic": "1", "Content-Type": "application/json" },
        method: data ? "POST" : "GET",
        body: JSON.stringify(data),
      });
      if (r.status === 401 || r.status === 204) {
        go(0);
        set(null);
        show(null);

        return;
      }
      if (r.status === 503) {
        set({ offline: true });
        show(null);
        return;
      }
      if (!r.ok)
        throw Error(r.status >= 500 ? "Server bermasalah" : await r.text());
      const { recovery, signOut, ...next } = await r.json();
      set(next);
      if (page === 4 && ["archiveRecord", "editRecord"].includes(data?.type)) {
        date(data.data.examDate);
        search("");
      }
      if (
        data?.type === "patient" &&
        !data.id &&
        data.data?.bookAfter === "on"
      ) {
        show({ kind: "visit", p: next.db.patients.at(-1) });
      } else
        show(recovery || signOut ? { kind: "saved", recovery, signOut } : null);
    } catch (e) {
      warn(e.message);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (!menu) return;
    const close = (e) => {
      if (e.key === "Escape") toggle(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menu]);
  useEffect(() => {
    request();
  }, []);
  if (snap === null) return <Auth reload={() => request()} />;
  if (snap?.offline)
    return <PublicClinic check={() => request()} busy={busy} error={error} />;
  if (!snap)
    return (
      <main className="login">
        <section>
          {error ? (
            <button onClick={() => request()}>Coba lagi</button>
          ) : (
            "Memuat klinik…"
          )}
        </section>
      </main>
    );
  if (snap.role === "pasien")
    return <Patient {...{ snap, request, error, busy, modal, open }} />;
  const { db } = snap,
    { patients, visits } = db,
    now = today(),
    home = page === 0;
  const person = (v) => patients.find((p) => p.id === v.patient);
  const send = (type, id, data) =>
    request("change", {
      type,
      id,
      data,
      rev: type === "visit" && data?.slotRev ? Number(data.slotRev) : snap.rev,
    });
  const rowDate = (x) => (page === 4 ? (x.record?.examDate ?? x.date) : x.date);
  const sorted = [...visits].sort(
    (a, b) =>
      rowDate(b).localeCompare(rowDate(a)) || a.time.localeCompare(b.time),
  );
  const daily = sorted.filter(
      (x) => x.date === (home ? now : day) && x.status !== 4,
    ),
    waiting = daily.filter((x) => x.status === 1),
    done = daily.filter((x) => x.status === 3);
  const match = (x) => x.toLowerCase().includes(q.toLowerCase());
  let rows = sorted.filter(
    (v) =>
      (!(home ? now : day) || rowDate(v) === (home ? now : day)) &&
      match(
        person(v).name + " " + v.reason + " " + v.doctor + " RM-" + v.patient,
      ) &&
      (filter === "" || v.status === +filter),
  );
  if (page === 3) rows = rows.filter((v) => [1, 2].includes(v.status));
  if (page === 4 || page === 5) rows = rows.filter((v) => v.record);
  if (page === 5) rows = rows.filter((v) => v.fee !== undefined);
  if (home) rows = rows.filter((v) => v.status !== 4);
  const detail = (v) => open({ kind: "detail", v });
  function avatar(p) {
    return (
      <span className={"avatar c" + (p.id % 4)}>
        {p.name
          .split(" ")
          .slice(0, 2)
          .map((x) => x[0])
          .join("")}
      </span>
    );
  }
  const newPatient = () => open({ kind: "patient" });
  const newVisit = () =>
    patients.length ? open({ kind: "visit", day }) : newPatient();
  const stats = (
    <div className="stats">
      {[CalendarDays, Clock3, Stethoscope, CheckCheck].map((Icon, i) => (
        <section key={i}>
          <span className={"tile c" + i}>
            <Icon />
          </span>
          <div>
            <small>
              {["Janji temu", "Menunggu", "Diperiksa", "Selesai"][i]}
            </small>
            <strong>
              {
                [
                  daily.length,
                  waiting.length,
                  daily.filter((v) => v.status === 2).length,
                  done.length,
                ][i]
              }
            </strong>
          </div>
        </section>
      ))}
    </div>
  );
  return (
    <>
      {menu && (
        <button
          className="menuShade"
          aria-label="Tutup navigasi"
          onClick={() => toggle(false)}
        />
      )}
      <aside id="clinicMenu" className={menu ? "visible" : ""}>
        <div className="brand">
          <img width="122" src="/Logo.png" alt="Klinik Gigi Drg. Anindyajati" />
          <button
            className="mobile"
            aria-label="Tutup menu"
            onClick={() => toggle(false)}
          >
            <X />
          </button>
        </div>
        {[
          LayoutDashboard,
          Users,
          CalendarDays,
          ListOrdered,
          ClipboardPlus,
          Wallet,
          ChartNoAxesCombined,
          UsersRound,
          Pill,
          Stethoscope,
          ClipboardList,
          ReceiptText,
        ].map((Icon, i) => (
          <div key={i}>
            {(i === 0 || i === 4) && <h4>{i ? "LAYANAN" : "MENU UTAMA"}</h4>}
            <button
              className={page === i ? "active" : ""}
              onClick={() => go(i)}
            >
              <Icon />
              {titles[i]}
              {i === 3 && (
                <em>
                  {
                    visits.filter((v) => v.status === 1 && v.date === now)
                      .length
                  }
                </em>
              )}
            </button>
          </div>
        ))}

        <Install />
        <footer>
          <div className="avatar c0">SA</div>
          <div>
            Superadmin
            <small>
              {snap.adminCount} dari {snap.adminLimit} akun
            </small>
          </div>
          {snap.auth && (
            <button
              aria-label="Keluar"
              title="Keluar"
              onClick={() => request("logout", {})}
            >
              <LogOut />
            </button>
          )}
        </footer>
      </aside>
      <main>
        <header className="row">
          <div className="flex items-center gap-3">
            <button
              className="mobile"
              aria-label="Buka menu"
              aria-controls="clinicMenu"
              aria-expanded={menu}
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <h2>{titles[page]}</h2>
          </div>
          <div className="flex items-center gap-4">
            <Notifications snap={snap} />
            <span className="date">
              <CalendarDays />
              {dateLabel(now)}
            </span>
            {snap.demo && <span className="badge c1">Mode demo</span>}
          </div>
        </header>
        <article>
          {home && (
            <>
              <div className="hero">
                <h1>Halo, Superadmin!</h1>
                <p>
                  Hari ini ada <b>{daily.length} janji temu</b> di klinik Anda.
                </p>
                <div className="flex gap-3">
                  <button onClick={newVisit}>
                    <CalendarPlus />
                    Buat Janji
                  </button>
                  <button className="white" onClick={newPatient}>
                    <Plus />
                    Pasien Baru
                  </button>
                </div>
              </div>
              {stats}
            </>
          )}
          {!home && page < 6 && (
            <div className="tools">
              {page !== 6 && (
                <label className="search">
                  <Search />
                  <input
                    placeholder="Cari pasien…"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              )}
              {page !== 1 && (
                <input
                  aria-label="Tanggal"
                  type="date"
                  value={day}
                  onChange={(e) =>
                    date(e.target.value || (page === 6 ? now : ""))
                  }
                />
              )}
              {page === 2 && (
                <select
                  value={filter}
                  onChange={(e) => filterBy(e.target.value)}
                >
                  <option value="">Semua status</option>
                  {stages.map((s, i) => (
                    <option value={i} key={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}
              {page === 4 && (
                <button onClick={() => open({ kind: "archiveStart", day })}>
                  <Plus />
                  Catat pemeriksaan lama
                </button>
              )}
              {page < 4 && (
                <button onClick={page === 1 ? newPatient : newVisit}>
                  <Plus />
                  {page === 1 ? "Pasien Baru" : "Buat Janji"}
                </button>
              )}
            </div>
          )}

          {page === 11 ? (
            <ServiceFees {...{ db, modal, open, send, error, busy }} />
          ) : page >= 9 ? (
            <Masters
              key={page}
              doctor={page === 9}
              {...{ db, modal, open, send, error, busy }}
            />
          ) : page === 8 ? (
            <Inventory {...{ db, modal, open, send, error, busy }} />
          ) : page === 7 ? (
            <UserList snap={snap} open={open} />
          ) : page === 6 ? (
            <Reports db={db} />
          ) : page === 1 ? (
            <section>
              <h2>Daftar pasien</h2>
              {patients
                .filter((p) => match(p.name + " " + p.phone + " RM-" + p.id))
                .reverse()
                .map((p) => (
                  <div key={p.id} className="flex items-center gap-2">
                    <button
                      className="item"
                      onClick={() => open({ kind: "history", p })}
                    >
                      {avatar(p)}
                      <div>
                        {p.name}
                        <small>
                          RM-{p.id} · {p.phone}
                        </small>
                      </div>
                      <ChevronRight />
                    </button>
                    <RowActions
                      open={open}
                      edit={{ kind: "patient", p }}
                      remove={{
                        type: "deletePatient",
                        id: p.id,
                        label: "profil " + p.name + " · RM-" + p.id,
                      }}
                    />
                  </div>
                ))}
            </section>
          ) : (
            <div className={home ? "panels" : ""}>
              <section className="schedule">
                <div className="row">
                  <h2>
                    {home
                      ? "Jadwal hari ini"
                      : titles[page] + " (" + rows.length + ")"}
                  </h2>
                  {home && (
                    <button className="plain" onClick={() => go(2)}>
                      Lihat semua <ArrowRight />
                    </button>
                  )}
                </div>
                <div className="overflow-auto">
                  <table>
                    <thead>
                      <tr>
                        <th>Waktu</th>
                        <th>Pasien</th>
                        <th>{page === 5 ? "Tagihan" : "Layanan"}</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((v) => (
                        <tr key={v.id} onClick={() => detail(v)}>
                          <td data-label="Waktu">
                            {v.time}
                            {!home && <small>{rowDate(v)}</small>}
                          </td>
                          <td data-label="Pasien">
                            <div className="flex items-center gap-2">
                              {avatar(person(v))}
                              {person(v).name}
                            </div>
                          </td>
                          <td data-label={page === 5 ? "Tagihan" : "Layanan"}>
                            {page === 5 ? money(v.fee) : v.reason}
                            {page === 5 && !!v.record?.drugs?.length && (
                              <small>
                                Termasuk obat {money(drugCost(v.record.drugs))}
                              </small>
                            )}
                            <small>{v.doctor}</small>
                          </td>
                          <td data-label="Status">
                            <span
                              className={
                                "badge c" +
                                (page === 5 ? (v.paid ? 3 : 1) : v.status)
                              }
                            >
                              {page === 5
                                ? v.paid
                                  ? "Lunas"
                                  : "Belum lunas"
                                : stages[v.status]}
                            </span>
                          </td>
                          <td data-label="Aksi">
                            <div className="flex items-center">
                              <VisitActions
                                {...{ page, v, p: person(v), open }}
                              />
                              <button aria-label="Detail" className="plain">
                                <ChevronRight />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!rows.length && <p className="p-6">Tidak ada kunjungan.</p>}
                </div>
              </section>
              {home && (
                <section>
                  <div className="row">
                    <h2>Antrean pasien</h2>
                    <em>{waiting.length}</em>
                  </div>
                  {daily
                    .filter((v) => v.status === 2)
                    .map((v) => (
                      <button
                        className="current"
                        key={v.id}
                        onClick={() => detail(v)}
                      >
                        <small>
                          <Activity /> Sedang diperiksa
                        </small>
                        {person(v).name}
                        <small>
                          {v.reason} · {v.time}
                        </small>
                      </button>
                    ))}
                  {waiting.map((v) => (
                    <button
                      className="item"
                      key={v.id}
                      onClick={() => detail(v)}
                    >
                      {avatar(person(v))}
                      <div>
                        {person(v).name}
                        <small>{v.reason}</small>
                      </div>
                      <small>{v.time}</small>
                    </button>
                  ))}
                  <button className="soft w-full mt-4" onClick={() => go(3)}>
                    Kelola antrean <ArrowRight />
                  </button>
                </section>
              )}
            </div>
          )}
        </article>
      </main>
      {page >= 8 ? null : modal?.kind === "user" ? (
        <UserForm {...{ snap, modal, open, send, error, busy }} />
      ) : modal?.kind === "saved" ? (
        <UserSaved {...{ modal, open }} />
      ) : modal?.kind === "remove" ? (
        <ConfirmDelete {...{ modal, open, send, error, busy }} />
      ) : (
        modal && (
          <Dialog
            key={modal.kind}
            {...{ modal, db, open, error, busy }}
            send={send}
          />
        )
      )}
    </>
  );
}

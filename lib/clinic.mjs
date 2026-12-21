import { whatsappNumber } from "./invoice.mjs";
import {
  resolveServices,
  savedServices,
  serviceSubtotal,
} from "./service-fees.mjs";
import {
  planPrescription,
  totalFee,
  serviceCost,
} from "./inventory/prescription.mjs";
import {
  poliOf,
  saveMaster,
  procedureCost,
  planProcedures,
} from "./masters.mjs";
export const defaultDoctors = () =>
  doctors.map((name, i) => ({
    id: "doctor-" + (i + 1),
    code: "D00" + (i + 1),
    name,
    active: true,
    poli: poliOf({ doctor: name }),
  }));
import { slots, sameDoctor } from "./schedule.mjs";
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
export const doctors = [
  "drg. Maya Putri",
  "dr. Bima Arya",
  "drg. Kevin Wijaya",
];
export const stages = [
  "Terjadwal",
  "Menunggu",
  "Diperiksa",
  "Selesai",
  "Batal",
];
export const money = (n) => "Rp " + Number(n).toLocaleString("id-ID");
export const teeth = [
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28, 48, 47, 46,
  45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38, 55, 54, 53, 52, 51, 61,
  62, 63, 64, 65, 85, 84, 83, 82, 81, 71, 72, 73, 74, 75,
];
export const conditions = [
  "Belum dicatat",
  "Sehat",
  "Karies",
  "Tambalan",
  "Hilang",
  "Mahkota",
];
export function seed(demo) {
  let patients = demo
    ? [
        "Nadia Rahma",
        "Rizky Pratama",
        "Alya Safitri",
        "Dimas Saputra",
        "Citra Lestari",
        "Andi Setiawan",
        "Bella Ananda",
        "Fajar Hadi",
        "Sinta Dewi",
        "Yusuf Akbar",
        "Laras Utami",
        "Bayu Kusuma",
      ].map((name, i) => ({
        id: i + 1,
        name,
        birth: "199" + (i % 10) + "-04-12",
        phone: "0800000000" + i,
        allergy: "Belum diketahui",
        gender: i % 2 ? "Laki-laki" : "Perempuan",
      }))
    : [];
  return {
    doctors: defaultDoctors(),
    procedures: [],
    services: [],
    patients,
    visits: patients.map(({ id }, i) => ({
      id,
      patient: id,
      date: today(),
      time: [
        "08:00",
        "08:30",
        "09:00",
        "09:30",
        "10:00",
        "10:30",
        "11:00",
        "11:30",
        "13:00",
        "13:30",
        "14:00",
        "15:00",
      ][i],
      doctor: doctors[i % 3],
      reason: [
        "Scaling gigi",
        "Konsultasi umum",
        "Tambal gigi",
        "Kontrol behel",
        "Pemeriksaan umum",
        "Pemeriksaan gigi",
      ][i % 6],
      status: i < 2 ? 3 : i === 2 ? 2 : i < 6 ? 1 : 0,
      ...(i < 2
        ? {
            record: {
              s: "Contoh keluhan",
              o: "Contoh pemeriksaan",
              a: "Contoh asesmen",
              p: "Kontrol",
              chart: {},
            },
            fee: i ? 150000 : 350000,
            paid: "Tunai",
            paidOn: today(),
          }
        : {}),
    })),
    log: [],
  };
}
function check(ok, msg = "Data tidak valid") {
  if (!ok) throw Error(msg);
}
function date(s) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export function change(db, { type, id, data }, actor = "system") {
  const nextId = (rows, deleted) =>
    1 +
    db.log.reduce(
      (n, e) => (e.type === deleted ? Math.max(n, e.id) : n),
      rows.reduce((n, row) => Math.max(n, row.id), 0),
    );
  const field = (k, required = true) => {
    let x = data[k];
    check(typeof x === "string" && x.length <= 2000 && (!required || x.trim()));
    return x.trim();
  };
  let v = db.visits.find((x) => x.id === id);
  const previousDate = v?.record?.examDate ?? v?.date;
  function clinical(visit) {
    const old = visit.record;
    const examDate =
      data.examDate === undefined
        ? (old?.examDate ?? (visit.date > today() ? today() : visit.date))
        : field("examDate");
    const patient = db.patients.find((x) => x.id === visit.patient);
    check(
      patient &&
        date(examDate) &&
        examDate <= today() &&
        (!patient.birth || examDate >= patient.birth),
      "Tanggal pemeriksaan harus antara tanggal lahir dan hari ini.",
    );
    const chart = data.chart ?? old?.chart ?? {},
      notes = data.notes ?? old?.notes ?? {};
    for (const obj of [chart, notes])
      check(
        obj && typeof obj === "object" && !Array.isArray(obj),
        "Format odontogram tidak valid.",
      );
    const valid = (k) => teeth.includes(Number(k)) && String(Number(k)) === k;
    for (const [k, x] of Object.entries(chart))
      check(valid(k) && conditions.includes(x), "Kondisi gigi tidak valid.");
    for (const [k, x] of Object.entries(notes))
      check(
        valid(k) && typeof x === "string" && x.length <= 300,
        "Catatan gigi tidak valid.",
      );
    const updatedAt = new Date().toISOString();
    return {
      s: field("s"),
      o: field("o"),
      a: field("a"),
      p: field("p"),
      rx: field("rx", false),
      chart,
      notes,
      examDate,
      updatedAt,
      recordedAt: old ? (old.recordedAt ?? null) : updatedAt,
    };
  }
  if (type === "archiveRecord") {
    check(
      !data.drugs?.length &&
        !data.procedures?.length &&
        data.fee === undefined &&
        !data.serviceId &&
        !data.serviceIds?.length,
      "Arsip tidak membuat tagihan atau mutasi obat.",
    );
    const patient = Number(data.patient),
      doctor = db.doctors.find((d) => d.id === data.doctorId);
    const time = field("time"),
      day = field("examDate");
    check(
      doctor && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
      "Pilih dokter dan jam pemeriksaan.",
    );
    check(
      !db.visits.some(
        (x) =>
          x.patient === patient &&
          (x.record?.examDate ?? x.date) === day &&
          x.time === time &&
          x.status !== 4,
      ),
      "Sudah ada kunjungan pada waktu tersebut. Gunakan rekam medis kunjungan itu.",
    );
    id = nextId(db.visits, "deleteVisit");
    v = {
      id,
      patient,
      doctorId: doctor.id,
      doctor: doctor.name,
      poli: doctor.poli,
      date: day,
      time,
      status: 3,
      archivedRecord: true,
      reason: field("reason"),
    };
    v.record = clinical(v);
    db.visits.push(v);
    db.log.unshift({ type, id, actor, examDate: day, at: v.record.recordedAt });
    return;
  }
  if (["doctorSave", "procedureSave", "serviceSave"].includes(type))
    id = saveMaster(db, type, id, data);
  else if (type === "serviceDelete") {
    const i = db.services?.findIndex((s) => s.id === id);
    check(i >= 0, "Layanan tidak ditemukan.");
    db.services.splice(i, 1);
  } else if (type === "deletePatient") {
    check(
      db.patients.some((p) => p.id === id),
      "Pasien tidak ditemukan.",
    );
    check(
      !db.accounts?.some((a) => a.patient === id),
      "Profil masih terhubung dengan akun pasien. Hapus akun melalui Manajemen Pengguna terlebih dahulu.",
    );
    check(
      !db.visits.some((x) => x.patient === id),
      "Pasien masih memiliki riwayat kunjungan. Profil dipertahankan untuk menjaga riwayat tersebut.",
    );
    db.patients = db.patients.filter((p) => p.id !== id);
  } else if (type === "patient") {
    let p = {
      name: field("name"),
      birth: field("birth"),
      phone: field("phone"),
      allergy: field("allergy", false),
      gender: field("gender"),
    };
    check(
      date(p.birth) && p.birth <= today() && /^[+0-9 ()-]{6,24}$/.test(p.phone),
      "Periksa tanggal lahir dan telepon",
    );
    p.invoiceConsent =
      data.invoiceConsent === "on" ? whatsappNumber(p.phone) : "";
    check(
      data.invoiceConsent !== "on" || p.invoiceConsent,
      "Nomor WhatsApp tidak valid.",
    );
    if (id) {
      let old = db.patients.find((x) => x.id === id);
      check(old);
      Object.assign(old, p);
    } else {
      id = nextId(db.patients, "deletePatient");
      db.patients.push({ ...p, id });
    }
  } else if (type === "visit" || type === "editVisit") {
    const edit = type === "editVisit";
    if (edit) check(v, "Kunjungan tidak ditemukan.");
    let patient = Number(data.patient),
      selected = field("doctor"),
      day = field("date"),
      time = field("time");
    const provider = db.doctors.find((d) => d.name === selected);
    check(
      provider &&
        (provider.active ||
          (edit &&
            (v.doctorId
              ? v.doctorId === provider.id
              : v.doctor === provider.name))),
      "Pilih dokter aktif.",
    );
    const { name: doctor, poli, id: doctorId } = provider;
    if (edit && v.record)
      check(
        patient === v.patient && poli === poliOf(v),
        "Pasien dan poli pada rekam medis tidak bisa dipindahkan.",
      );
    check(
      db.patients.some((x) => x.id === patient) &&
        date(day) &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
    );
    const unchanged =
      edit &&
      sameDoctor(v, provider) &&
      patient === v.patient &&
      day === v.date &&
      time === v.time;
    const slot = unchanged
      ? { duration: v.duration ?? 30 }
      : slots(db, provider, patient, day, edit ? v : null).find(
          (s) => s.time === time,
        );
    check(
      slot && (!data.duration || Number(data.duration) === slot.duration),
      "Jam tidak tersedia atau bentrok. Pilih ulang jadwal praktik.",
    );
    if (!edit) id = nextId(db.visits, "deleteVisit");
    const details = {
      duration: slot.duration,
      id,
      patient,
      doctor,
      doctorId,
      poli,
      date: day,
      time,
      reason: field("reason"),
    };
    if (edit) {
      if (v.status < 3 && data.status !== undefined) {
        check(["0", "1", "2"].includes(data.status));
        v.status = Number(data.status);
      }
      Object.assign(v, details);
    } else db.visits.push({ ...details, status: 0 });
  } else {
    check(v, "Kunjungan tidak ditemukan");
    if (
      v.record?.drugs?.length &&
      ["deleteVisit", "deleteRecord", "deleteBill"].includes(type)
    )
      throw Error(
        "Ada obat yang sudah diserahkan. Periksa dan koreksi pengeluaran di Rekam Medis sebelum menghapus data ini.",
      );
    if (
      v.record?.procedures?.length &&
      ["deleteVisit", "deleteRecord", "deleteBill"].includes(type)
    )
      throw Error("Koreksi tindakan terlebih dahulu di rekam medis.");
    if (type === "deleteVisit") {
      db.visits = db.visits.filter((x) => x !== v);
    } else if (type === "deleteRecord" && v.record) {
      check(!v.paid, "Hapus pembayaran terkait terlebih dahulu.");
      delete v.record;
      delete v.fee;
      delete v.serviceFee;
      v.status = 2;
      delete v.archivedRecord;
    } else if (type === "deleteBill" && v.record) {
      delete v.record.service;
      delete v.record.services;
      delete v.paid;
      delete v.paidOn;
      delete v.fee;
      delete v.serviceFee;
    } else if (type === "editBill" && v.record) {
      const selected = resolveServices(db, v, data);
      const fee = selected.length
        ? serviceSubtotal(selected)
        : Number(field("fee"));
      check(Number.isSafeInteger(fee) && fee >= 0);
      check(["", "Tunai", "Transfer", "QRIS"].includes(data.method));
      const service = fee + procedureCost(v.record.procedures);
      v.fee = totalFee(service, v.record.drugs);
      delete v.record.service;
      v.record.services = selected;
      v.serviceFee = service;
      if (data.method) {
        check(
          date(data.paidOn) && data.paidOn <= today(),
          "Tanggal pembayaran tidak valid.",
        );
        v.paid = data.method;
        v.paidOn = data.paidOn;
      } else {
        delete v.paid;
        delete v.paidOn;
      }
    } else if (type === "advance" && v.status < 2) v.status++;
    else if (type === "cancel" && v.status < 2) v.status = 4;
    else if (
      (type === "record" && v.status === 2) ||
      (type === "editRecord" && v.record)
    ) {
      const fields = clinical(v);
      if (v.archivedRecord)
        check(
          !data.drugs?.length && !data.procedures?.length,
          "Arsip hanya menerima catatan klinis.",
        );
      const procedures = planProcedures(db, v, data.procedures);
      const selected = resolveServices(db, v, data);
      const prior = savedServices(v.record);
      check(
        !v.archivedRecord ||
          (data.serviceIds === undefined && data.serviceId === undefined),
        "Arsip tidak menerima biaya layanan.",
      );
      check(
        !v.paid ||
          (selected.length === prior.length &&
            selected.every((s) => prior.includes(s))),
        "Ubah biaya yang sudah lunas melalui menu Pembayaran.",
      );
      const extra = selected.length
        ? serviceSubtotal(selected)
        : v.fee === undefined ||
            (!v.paid &&
              (data.procedures !== undefined ||
                data.serviceIds !== undefined ||
                data.serviceId !== undefined) &&
              data.fee !== undefined)
          ? Number(
              data.fee === undefined && (procedures.length || v.archivedRecord)
                ? 0
                : field("fee"),
            )
          : serviceCost(v) - procedureCost(v.record?.procedures);
      check(
        Number.isSafeInteger(extra) && extra >= 0,
        "Periksa biaya tambahan.",
      );
      const service = extra + procedureCost(procedures);
      const { lines, moves } = planPrescription(db, v, data.drugs, today());
      if (moves.some((m) => m.delta > 0))
        check(
          data.confirmCorrection === true,
          "Konfirmasikan bahwa jumlah yang dikoreksi memang masih ada di klinik.",
        );
      const fee = totalFee(service, lines);
      v.record = {
        ...fields,
        procedures,
        drugs: lines,
        services: selected,
      };
      if (
        type === "record" ||
        selected.length ||
        v.fee !== undefined ||
        procedures.length ||
        lines.length ||
        data.fee !== undefined
      ) {
        v.serviceFee = service;
        v.fee = fee;
      }
      for (const move of moves)
        (db.moves ??= []).push({
          ...move,
          id: crypto.randomUUID(),
          actor,
          at: new Date().toISOString(),
        });
      v.status = 3;
    } else if (
      type === "pay" &&
      v.fee !== undefined &&
      v.status === 3 &&
      !v.paid &&
      ["Tunai", "Transfer", "QRIS"].includes(data.method)
    ) {
      v.paid = data.method;
      v.paidOn = today();
    } else throw Error("Status tidak sesuai");
  }
  db.log.unshift({
    type,
    id,
    at: new Date().toISOString(),
    ...(["record", "editRecord"].includes(type)
      ? { actor, previousDate, examDate: v.record.examDate }
      : {}),
  });
}

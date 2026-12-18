import { stages } from "../clinic.mjs";
import {
  serviceCost,
  drugCost,
  prescriptionText,
} from "../inventory/prescription.mjs";
import { balances, kinds } from "../inventory/stock.mjs";
export const catalog = {
  Pelayanan: [
    "Kunjungan",
    "Pasien per periode",
    "Aktivitas dokter",
    "Rekap poli",
    "Layanan terbanyak",
    "Diagnosis",
    "Resep",
    "Rincian tindakan",
    "Kunjungan batal",
  ],
  Keuangan: ["Tagihan", "Penerimaan", "Metode pembayaran", "Piutang"],
  Farmasi: [
    "Nilai persediaan",
    "Stok minimum",
    "Kedaluwarsa",
    "Mutasi obat",
    "Pembelian obat",
    "Pemakaian obat",
    "Stok opname",
    "Pemusnahan",
  ],
};
export const snapshots = ["Nilai persediaan", "Stok minimum", "Kedaluwarsa"];
const sum = (list, fn) => list.reduce((n, x) => n + fn(x), 0);
function group(rows, key, build) {
  const map = new Map();
  for (const row of rows) {
    const name = key(row);
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(row);
  }
  return Array.from(map, ([name, group]) => build(name, group));
}
export function report(
  db,
  {
    name,
    start,
    end,
    doctor = "",
    poli = "",
    method = "",
    status = "",
    drug = "",
  },
) {
  const pharmacy = catalog.Farmasi.includes(name),
    finance = catalog.Keuangan.includes(name);
  const inPeriod = (d) => d >= start && d <= end;
  const byDate = (a, b) =>
    b.date.localeCompare(a.date) || b.time.localeCompare(a.time);
  const clinic = (v) =>
    v.poli ?? (v.doctor.startsWith("drg") ? "Gigi" : "Umum");
  const available = db.visits.filter(
    (v) => (!doctor || v.doctor === doctor) && (!poli || clinic(v) === poli),
  );
  const visits = available
    .filter((v) => inPeriod(v.date) && (status === "" || v.status === +status))
    .sort(byDate);
  const valid = visits.filter((v) => v.status !== 4),
    done = valid.filter((v) => v.status === 3);
  const billed = done.filter((v) => v.fee != null);
  const paid = available
    .filter(
      (v) => v.paid && inPeriod(v.paidOn) && (!method || v.paid === method),
    )
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  const outstanding = billed.filter((v) => !v.paid);
  const person = (v) => db.patients.find((p) => p.id === v.patient);
  const patient = (v) => person(v)?.name || "—";
  const table = (columns, rows, currency = [], totals = []) => ({
    columns,
    rows,
    currency,
    totals,
  });
  const tally = (rows) => [
    rows.length,
    rows.filter((v) => v.status === 3).length,
    rows.filter((v) => v.status === 4).length,
    new Set(rows.filter((v) => v.status !== 4).map((v) => v.patient)).size,
  ];
  let result,
    basis = "Tanggal kunjungan";
  const metrics = finance
    ? [
        ["Nilai tagihan", sum(billed, (v) => v.fee), true],
        ["Penerimaan", sum(paid, (v) => v.fee), true],
        ["Piutang saat ini", sum(outstanding, (v) => v.fee), true],
        ["Belum lunas", outstanding.length],
      ]
    : [
        ["Kunjungan", visits.length],
        ["Selesai", done.length],
        ["Batal", visits.length - valid.length],
        ["Pasien unik", new Set(valid.map((v) => v.patient)).size],
      ];
  switch (name) {
    case "Kunjungan":
    case "Kunjungan batal":
      result = table(
        [
          "Tanggal",
          "Jam",
          "No. RM",
          "Pasien",
          "Poli",
          "Dokter",
          "Layanan",
          "Status",
        ],
        visits
          .filter((v) => name === "Kunjungan" || v.status === 4)
          .map((v) => [
            v.date,
            v.time,
            v.patient,
            patient(v),
            clinic(v),
            v.doctor,
            v.reason,
            stages[v.status],
          ]),
      );
      break;
    case "Pasien per periode":
      basis =
        "Kunjungan selain batal · baru/lama menurut kunjungan pertama tercatat";
      result = table(
        [
          "No. RM",
          "Pasien",
          "Jenis kelamin",
          "Jenis pasien",
          "Kunjungan",
          "Terakhir",
        ],
        group(
          valid,
          (v) => v.patient,
          (id, g) => [
            id,
            patient(g[0]),
            person(g[0])?.gender,
            db.visits.some(
              (v) => v.patient === id && v.date < start && v.status !== 4,
            )
              ? "Lama"
              : "Baru",
            g.length,
            g[0].date,
          ],
        ),
        [],
        [4],
      );
      break;
    case "Aktivitas dokter":
    case "Rekap poli":
      result = table(
        [
          name === "Rekap poli" ? "Poli" : "Dokter",
          "Kunjungan",
          "Selesai",
          "Batal",
          "Pasien unik",
        ],
        group(
          visits,
          name === "Rekap poli" ? clinic : (v) => v.doctor,
          (k, g) => [k, ...tally(g)],
        ),
        [],
        [1, 2, 3],
      );
      break;
    case "Layanan terbanyak":
    case "Diagnosis":
      basis = "Kunjungan selesai · dikelompokkan sesuai teks yang dicatat";
      result = table(
        [
          name === "Diagnosis" ? "Asesmen SOAP" : "Layanan",
          "Jumlah",
          "Pasien unik",
        ],
        group(
          done,
          (v) =>
            (name === "Diagnosis" ? v.record?.a : v.reason)?.trim() ||
            "Belum diisi",
          (k, g) => [k, g.length, new Set(g.map((v) => v.patient)).size],
        ).sort((a, b) => b[1] - a[1]),
        [],
        [1],
      );
      break;
    case "Resep":
      basis =
        "Tanggal kunjungan · hanya obat dari persediaan masuk ke biaya obat";
      result = table(
        [
          "Tanggal",
          "Kunjungan",
          "No. RM",
          "Pasien",
          "Dokter",
          "Resep",
          "Biaya obat",
        ],
        done
          .filter((v) => prescriptionText(v.record))
          .map((v) => [
            v.date,
            v.id,
            v.patient,
            patient(v),
            v.doctor,
            prescriptionText(v.record),
            drugCost(v.record.drugs),
          ]),
        [6],
        [6],
      );
      break;
    case "Rincian tindakan":
      basis = "Tanggal kunjungan · tarif saat tindakan dicatat";
      result = table(
        [
          "Tanggal",
          "Kunjungan",
          "Pasien",
          "Dokter",
          "Poli",
          "Kode",
          "Tindakan",
          "Jumlah",
          "Satuan",
          "Tarif",
          "Subtotal",
        ],
        billed.flatMap((v) =>
          (v.record?.procedures || []).map((x) => [
            v.date,
            v.id,
            patient(v),
            v.doctor,
            clinic(v),
            x.code,
            x.name,
            x.qty,
            x.unit,
            x.price,
            x.qty * x.price,
          ]),
        ),
        [9, 10],
        [10],
      );
      break;
    case "Tagihan":
    case "Piutang":
      basis = "Tanggal kunjungan · status pembayaran terkini";
      result = table(
        [
          "Tanggal",
          "Tagihan",
          "Pasien",
          "Dokter",
          "Layanan",
          "Status",
          "Biaya layanan",
          "Biaya obat",
          "Nilai",
        ],
        (name === "Piutang" ? outstanding : billed).map((v) => [
          v.date,
          v.id,
          patient(v),
          v.doctor,
          v.reason,
          v.paid ? "Lunas" : "Belum lunas",
          serviceCost(v),
          drugCost(v.record?.drugs),
          v.fee,
        ]),
        [6, 7, 8],
        [6, 7, 8],
      );
      break;
    case "Penerimaan":
    case "Metode pembayaran":
      basis = "Tanggal pembayaran";
      result =
        name === "Penerimaan"
          ? table(
              [
                "Dibayar",
                "Tagihan",
                "Pasien",
                "Dokter",
                "Metode",
                "Layanan",
                "Obat",
                "Jumlah",
              ],
              paid.map((v) => [
                v.paidOn,
                v.id,
                patient(v),
                v.doctor,
                v.paid,
                serviceCost(v),
                drugCost(v.record?.drugs),
                v.fee,
              ]),
              [5, 6, 7],
              [5, 6, 7],
            )
          : table(
              ["Metode", "Transaksi", "Jumlah"],
              group(
                paid,
                (v) => v.paid,
                (k, g) => [k, g.length, sum(g, (v) => v.fee)],
              ),
              [2],
              [1, 2],
            );
      break;
  }
  if (pharmacy) {
    const { items, batches } = balances(db, end);
    const meds = items.filter((i) => !drug || drug === i.id);
    const lots = batches.filter((b) => (!drug || drug === b.drug) && b.qty > 0);
    const item = (id) => items.find((i) => i.id === id);
    const batch = (m) => batches.find((b) => b.id === m.batch);
    const moves = (db.moves || [])
      .filter((m) => inPeriod(m.date) && (!drug || drug === m.drug))
      .reverse();
    const snapshot = snapshots.includes(name);
    basis = snapshot
      ? "Saldo akhir tanggal pilihan · harga beli per batch"
      : "Tanggal mutasi WIB";
    metrics.splice(
      0,
      4,
      ...(snapshot
        ? [
            ["Jenis obat", meds.length],
            ["Batch bersaldo", lots.length],
            ["Batch kedaluwarsa", lots.filter((b) => b.expiry <= end).length],
            ["Nilai fisik", sum(meds, (i) => i.value), true],
          ]
        : [
            ["Transaksi", moves.length],
            ["Penerimaan stok", moves.filter((m) => m.kind === "in").length],
            ["Pengeluaran", moves.filter((m) => m.kind === "out").length],
            [
              "Nilai pembelian",
              sum(moves, (m) => (m.kind === "in" ? m.delta * batch(m).buy : 0)),
              true,
            ],
          ]),
    );
    if (name === "Nilai persediaan")
      result = table(
        ["Kode", "Nama", "Satuan", "Fisik", "Tersedia", "Nilai fisik"],
        meds.map((i) => [i.code, i.name, i.unit, i.physical, i.qty, i.value]),
        [5],
        [5],
      );
    else if (name === "Stok minimum")
      result = table(
        ["Kode", "Nama", "Satuan", "Tersedia", "Minimum", "Kekurangan"],
        meds
          .filter((i) => i.qty <= i.min && (!i.archived || i.physical))
          .map((i) => [i.code, i.name, i.unit, i.qty, i.min, i.min - i.qty]),
      );
    else if (name === "Kedaluwarsa")
      result = table(
        [
          "Obat",
          "Batch",
          "Kedaluwarsa",
          "Pemasok",
          "Fisik",
          "Satuan",
          "Status",
          "Nilai",
        ],
        lots
          .filter((b) => b.state !== "Aman")
          .map((b) => [
            item(b.drug).name,
            b.lot,
            b.expiry,
            b.supplier,
            b.qty,
            item(b.drug).unit,
            b.state,
            b.qty * b.buy,
          ]),
        [7],
        [7],
      );
    else if (name === "Pembelian obat")
      result = table(
        [
          "Tanggal",
          "Obat",
          "Batch",
          "Pemasok",
          "Referensi",
          "Jumlah",
          "Satuan",
          "Harga beli",
          "Nilai",
        ],
        moves
          .filter((m) => m.kind === "in")
          .map((m) => [
            m.date,
            item(m.drug).name,
            batch(m).lot,
            batch(m).supplier,
            m.note,
            m.delta,
            item(m.drug).unit,
            batch(m).buy,
            m.delta * batch(m).buy,
          ]),
        [7, 8],
        [8],
      );
    else {
      const kind = {
        "Pemakaian obat": "out",
        "Stok opname": "count",
        Pemusnahan: "discard",
      }[name];
      result = table(
        [
          "Tanggal",
          "Obat",
          "Batch",
          "Jenis",
          "Awal",
          "Perubahan",
          "Akhir",
          "Satuan",
          "Kunjungan",
          "Alasan",
          "Petugas",
        ],
        moves
          .filter(
            (m) =>
              !kind ||
              kind === m.kind ||
              (kind === "out" && m.kind === "correction"),
          )
          .map((m) => [
            m.date,
            item(m.drug).name,
            batch(m).lot,
            kinds[m.kind],
            m.balance - m.delta,
            m.delta,
            m.balance,
            item(m.drug).unit,
            m.visit,
            m.note,
            m.actor,
          ]),
      );
    }
  }
  return { ...result, metrics, basis };
}

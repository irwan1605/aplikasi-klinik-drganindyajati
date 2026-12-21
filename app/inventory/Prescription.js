import { procedureCost, poliOf } from "../../lib/masters.mjs";
import { Pill, Trash2 } from "lucide-react";
import { balances } from "../../lib/inventory/stock.mjs";
import {
  drugCost,
  planPrescription,
  serviceCost,
} from "../../lib/inventory/prescription.mjs";
import { money, today } from "../../lib/clinic.mjs";
export function BillLines({
  visit,
  selectedService = visit.record?.service,
  procedures = visit.record?.procedures || [],
  service = serviceCost(visit) - procedureCost(procedures),
  lines = visit.record?.drugs || [],
  total = false,
}) {
  const drugs = drugCost(lines);
  return (
    <div className="rxBill">
      <div className="row">
        <span>
          {selectedService
            ? "Biaya layanan · " + selectedService.name
            : "Biaya layanan"}
        </span>
        <b>{money(service)}</b>
      </div>
      {procedures.map((x) => (
        <div key={x.id} className="row">
          <span>
            {x.name}
            <small>
              {x.qty} {x.unit} × {money(x.price)}
            </small>
          </span>
          <b>{money(x.qty * x.price)}</b>
        </div>
      ))}
      {procedures.length > 0 && (
        <div className="row">
          <span>Subtotal tindakan</span>
          <b>{money(procedureCost(procedures))}</b>
        </div>
      )}
      {lines.map((d) => (
        <div key={d.drug} className="row">
          <span>
            {d.name}
            <small>
              {d.qty} {d.unit} × {money(d.price)}
            </small>
          </span>
          <span>{money(d.qty * d.price)}</span>
        </div>
      ))}
      {lines.length > 0 && (
        <div className="row">
          <span>Subtotal obat</span>
          <b>{money(drugs)}</b>
        </div>
      )}
      {total && (
        <div className="row rxTotal">
          <b>Total tagihan</b>
          <b>{money(Number(service) + procedureCost(procedures) + drugs)}</b>
        </div>
      )}
    </div>
  );
}
export function ServiceInput({ db, v, fee, setFee, service, setService }) {
  const old = v.record?.service;
  const available = (db.services ?? []).filter(
    (s) => s.active && s.poli === poliOf(v) && s.id !== old?.id,
  );
  const options = old ? [old, ...available] : available;
  return (
    <>
      <label>
        Biaya layanan · Poli {poliOf(v)}
        <select
          name="serviceId"
          value={service?.id ?? ""}
          onChange={(e) => {
            const next = options.find((s) => s.id === e.target.value);
            setService(next);
            setFee(String(next?.price ?? 0));
          }}
        >
          <option value="">Tanpa layanan / nominal manual</option>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} · {s.name} — {money(s.price)}
              {s === old ? " (tarif tersimpan)" : ""}
            </option>
          ))}
        </select>
        {!options.length && (
          <small>
            Belum ada tarif aktif untuk poli ini. Tambahkan di Master Biaya
            Layanan.
          </small>
        )}
      </label>
      <label>
        Tarif layanan di luar tindakan dan obat (Rp)
        <input
          name="fee"
          type="number"
          min="0"
          step="1"
          required
          readOnly={!!service}
          value={fee}
          onChange={(e) => setFee(e.target.value)}
        />
      </label>
    </>
  );
}
export default function Prescription({
  db,
  v,
  lines,
  setLines,
  fee,
  setFee,
  service,
  setService,
  procedures,
}) {
  const items = balances(db).items;
  const previous = v.record?.drugs || [];
  const available = items.filter(
    (i) => !i.archived && i.qty > 0 && !lines.some((l) => l.drug === i.id),
  );
  const update = (id, patch) =>
    setLines(lines.map((l) => (l.drug === id ? { ...l, ...patch } : l)));
  let plan, warning;
  try {
    plan = planPrescription(db, v, lines, today());
  } catch (e) {
    warning = e.message;
  }
  const corrections = plan?.moves.filter((m) => m.delta > 0) || [];
  return (
    <>
      <div className="rxBox">
        <h3 className="flex items-center gap-2">
          <Pill size={20} />
          Obat yang diserahkan
        </h3>
        <p>
          Masukkan jumlah yang benar-benar diberikan. Saat disimpan, stok
          berkurang dan harga jual masuk ke tagihan.
        </p>
        {!v.paid ? (
          <label>
            Pilih dari stok
            <select
              value=""
              onChange={(e) => {
                if (e.target.value)
                  setLines([
                    ...lines,
                    { drug: e.target.value, qty: 1, instructions: "" },
                  ]);
              }}
            >
              <option value="">
                {available.length
                  ? "Pilih obat untuk ditambahkan"
                  : "Tidak ada obat lain dengan stok tersedia"}
              </option>
              {available.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} · {i.name} · {i.qty} {i.unit} · {money(i.price)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <small>Tagihan sudah lunas. Jumlah obat terkunci.</small>
        )}
        {lines.map((l) => {
          const item = items.find((i) => i.id === l.drug),
            prior = previous.find((p) => p.drug === l.drug);
          const price = prior?.price ?? item?.price,
            unit = prior?.unit ?? item?.unit;
          const alloc = plan?.lines.find((d) => d.drug === l.drug)?.allocations;
          return (
            <div className="rxLine" key={l.drug}>
              <div className="row">
                <b>{prior?.name || item?.name}</b>
                {!v.paid && (
                  <button
                    className="plain"
                    type="button"
                    aria-label="Hapus obat dari resep"
                    onClick={() =>
                      setLines(lines.filter((x) => x.drug !== l.drug))
                    }
                  >
                    <Trash2 color="#b4233c" />
                  </button>
                )}
              </div>
              <small>
                Stok tersedia {item?.qty} {unit} · {money(price)} per {unit}
              </small>
              <div className="grid grid-cols-[1fr_2fr] gap-3">
                <label>
                  Jumlah ({unit})
                  <input
                    type="number"
                    readOnly={!!v.paid}
                    required
                    min="1"
                    step="1"
                    max={(item?.qty || 0) + (prior?.qty || 0)}
                    value={l.qty || ""}
                    onChange={(e) =>
                      update(l.drug, { qty: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Aturan pakai
                  <input
                    maxLength={500}
                    placeholder="Sesuai instruksi dokter"
                    value={l.instructions}
                    onChange={(e) =>
                      update(l.drug, { instructions: e.target.value })
                    }
                  />
                </label>
              </div>
              {alloc && (
                <small>
                  Batch {alloc.map((a) => a.lot + " × " + a.qty).join(", ")}
                </small>
              )}
            </div>
          );
        })}
        {warning && (
          <p role="alert" className="text-red-700">
            {warning}
          </p>
        )}
        {corrections.length > 0 && (
          <label className="rxCheck" key={JSON.stringify(corrections)}>
            <input type="checkbox" name="confirmCorrection" required />
            Saya memastikan jumlah yang dikoreksi masih ada di klinik dan sesuai
            dengan batch asal (
            {corrections.map((m) => m.lot + " +" + m.delta).join(", ")}).
          </label>
        )}
      </div>
      {!v.paid && (
        <ServiceInput {...{ db, v, fee, setFee, service, setService }} />
      )}
      {plan && (
        <BillLines
          procedures={procedures}
          visit={v}
          service={Number(fee)}
          selectedService={service ?? null}
          lines={plan.lines}
          total
        />
      )}
    </>
  );
}

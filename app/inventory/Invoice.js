import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { money } from "../../lib/clinic.mjs";
import { poliOf } from "../../lib/masters.mjs";
import { date, invoiceGroups } from "../../lib/invoice.mjs";
import InvoiceActions from "./InvoiceActions";

export function Invoice({ visit: v, patient, logoRef }) {
  const record = v.record;
  const groups = invoiceGroups(v);
  let number = 0;
  return (
    <div className="invoiceSheet">
      <div className="invoiceHead">
        <img ref={logoRef} src="/Logo.png" alt="Logo klinik" />
        <div>
          <h1>Klinik Gigi Drg. Anindyajati</h1>Tagihan pembayaran pasien
        </div>
        <div className="invoiceId">
          No. tagihan<b>#{v.id}</b>
        </div>
      </div>
      <div className="invoiceInfo">
        <div>
          Nama pasien<b>{patient.name}</b>
        </div>
        <div>
          No. rekam medis<b>RM-{patient.id}</b>
        </div>
        <div>
          Tanggal pemeriksaan<b>{date(record.examDate ?? v.date)}</b>
        </div>
        <div>
          Dokter<b>{v.doctor}</b>
        </div>
        <div>
          Poli<b>{poliOf(v)}</b>
        </div>
        <div>
          Status pembayaran<b>{v.paid ? "Lunas" : "Belum lunas"}</b>
        </div>
      </div>
      <table aria-label="Rincian tagihan">
        <colgroup>
          {[7, 32, 20, 8, 12, 21].map((w) => (
            <col key={w} style={{ width: w + "%" }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th>No.</th>
            <th>Rincian biaya</th>
            <th>Harga satuan</th>
            <th>Qty</th>
            <th>Satuan</th>
            <th>Subtotal</th>
          </tr>
        </thead>
        {groups.map(([title, rows]) => (
          <tbody key={title}>
            <tr className="invoiceCategory">
              <th colSpan={6}>{title}</th>
            </tr>
            {rows.map((row, i) => (
              <tr key={i}>
                <td>{++number}</td>
                <td>{row.name}</td>
                <td>{money(row.price)}</td>
                <td>{row.qty ?? 1}</td>
                <td>{row.unit || "kali"}</td>
                <td>{money(row.price * (row.qty ?? 1))}</td>
              </tr>
            ))}
            <tr className="invoiceSubtotal">
              <td colSpan={5}>
                {rows.length
                  ? "Subtotal " + title.toLowerCase()
                  : "Tidak ada biaya " + title.toLowerCase()}
              </td>
              <td>
                {money(
                  rows.reduce((sum, r) => sum + r.price * (r.qty ?? 1), 0),
                )}
              </td>
            </tr>
          </tbody>
        ))}
      </table>
      <div className="invoiceEnd">
        <div className="invoiceTotal">
          <span>Total pembayaran</span>
          <b>{money(v.fee)}</b>
        </div>
        <div className="invoicePayment">
          <div>
            Metode pembayaran<b>{v.paid || "—"}</b>
          </div>
          <div>
            Tanggal pembayaran<b>{date(v.paidOn)}</b>
          </div>
          <div>
            Sisa tagihan<b>{money(v.paid ? 0 : v.fee)}</b>
          </div>
        </div>
        <div className="invoiceSign">
          <div>
            Pasien<b>{patient.name}</b>
          </div>
          <div>
            Petugas kasir<b>Nama dan tanda tangan</b>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PrintInvoice({ visit, patient }) {
  const [printing, setPrinting] = useState(false);
  const logo = useRef(null);
  useEffect(() => {
    if (!printing) return;
    let cancelled = false;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    logo.current
      .decode()
      .catch(() => {})
      .then(() => {
        if (!cancelled) window.print();
      });
    return () => {
      cancelled = true;
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);
  return (
    <div className="invoiceActions">
      <button
        type="button"
        disabled={printing}
        onClick={() => setPrinting(true)}
      >
        Cetak tagihan
      </button>
      <InvoiceActions visit={visit} patient={patient} />
      {printing &&
        createPortal(
          <Invoice visit={visit} patient={patient} logoRef={logo} />,
          document.body,
        )}
    </div>
  );
}

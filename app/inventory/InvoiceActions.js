import { useState, useEffect, useRef } from "react";
import { Download, MessageCircle, X } from "lucide-react";
import { whatsappNumber } from "../../lib/invoice.mjs";

function download(file) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function ShareInvoice({ file, patient, close }) {
  const dialog = useRef(null);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const number = whatsappNumber(patient.phone);
  const canShare = !!navigator.share && navigator.canShare?.({ files: [file] });
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  async function share() {
    setSharing(true);
    try {
      await navigator.share({ files: [file] });
      close();
    } catch (e) {
      if (e.name !== "AbortError")
        setError(
          "Gagal berbagi berkas. Gunakan unduhan dan lampirkan PDF secara manual.",
        );
    } finally {
      setSharing(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="waInvoice"
      aria-label="Kirim tagihan melalui WhatsApp"
      onCancel={close}
    >
      <div className="row">
        <h3>Kirim via WhatsApp</h3>
        <button
          type="button"
          aria-label="Tutup pilihan WhatsApp"
          className="plain"
          onClick={close}
        >
          <X />
        </button>
      </div>
      <p>
        {patient.name} · {patient.phone || "Nomor belum tersedia"}
      </p>
      <small>{file.name}</small>
      {canShare && (
        <>
          <p>
            Pilih WhatsApp, lalu periksa kontak penerima sebelum mengirim PDF.
          </p>
          <button type="button" disabled={sharing} onClick={share}>
            Bagikan PDF
          </button>
        </>
      )}
      <p>
        {canShare ? "Pilihan lain tersedia. " : ""}Unduh PDF, buka WhatsApp,
        lalu lampirkan berkas sebagai Dokumen. Pastikan penerima sudah benar.
      </p>
      <button type="button" className="soft" onClick={() => download(file)}>
        Unduh PDF
      </button>
      <a
        href={number ? "https://wa.me/" + number : "https://web.whatsapp.com/"}
        target="_blank"
        rel="noopener noreferrer"
      >
        {number ? "Buka chat +" + number : "Buka WhatsApp Web"}
      </a>
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
export default function InvoiceActions({ visit, patient }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const sending = useRef(false);
  async function sendDirect() {
    if (sending.current) return;
    sending.current = true;
    setError("");
    setBusy(true);
    setStatus("Mengirim PDF ke WhatsApp…");
    try {
      const response = await fetch("/api/invoice/" + visit.id + "/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Clinic": "1" },
        body: JSON.stringify({
          phone: whatsappNumber(patient.phone),
          patient: patient.id,
          fee: visit.fee,
          paid: visit.paid,
          updatedAt: visit.record.updatedAt,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.accepted) {
        setStatus("");
        setError(result.error || "Pengiriman belum terkonfirmasi.");
      } else
        setStatus(
          "WhatsApp menerima permintaan pengiriman ke " + patient.phone + ".",
        );
    } catch {
      setStatus("");
      setError(
        "Pengiriman belum terkonfirmasi. Periksa WhatsApp sebelum mencoba lagi.",
      );
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }
  async function prepare(share) {
    setStatus("");
    setBusy(true);
    setError("");
    try {
      const { invoiceFile } = await import("./invoice-pdf.mjs");
      const pdf = await invoiceFile(visit, patient);
      if (share) setFile(pdf);
      else download(pdf);
    } catch {
      setError(
        "PDF belum berhasil dibuat. Coba lagi atau gunakan Cetak tagihan.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        disabled={busy}
        type="button"
        className="soft"
        onClick={() => prepare(false)}
      >
        <Download />
        Unduh PDF
      </button>
      <button
        disabled={busy}
        type="button"
        className="invoiceWA"
        onClick={sendDirect}
      >
        <MessageCircle />
        Kirim WhatsApp
      </button>
      <button
        type="button"
        className="soft"
        disabled={busy}
        onClick={() => prepare(true)}
      >
        Bagikan manual
      </button>
      <small>WhatsApp pasien · {patient.phone || "Nomor belum diisi"}</small>
      {(status || busy) && (
        <small role="status">{status || "Menyiapkan PDF…"}</small>
      )}
      {error && <small role="alert">{error}</small>}
      {file && (
        <ShareInvoice
          file={file}
          patient={patient}
          close={() => setFile(null)}
        />
      )}
    </>
  );
}

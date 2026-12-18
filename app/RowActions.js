import { Pencil, Trash2 } from "lucide-react";
export function RowActions({ open, edit, remove }) {
  return (
    <div className="rowActions" onClick={(e) => e.stopPropagation()}>
      <button
        className="plain"
        title="Edit"
        aria-label="Edit"
        onClick={() => open(edit)}
      >
        <Pencil />
      </button>
      <button
        className="plain"
        disabled={!remove}
        title={remove ? "Hapus" : "Tidak dapat menghapus akun sendiri"}
        aria-label="Hapus"
        onClick={() => open({ kind: "remove", ...remove })}
      >
        <Trash2 />
      </button>
    </div>
  );
}
export function ConfirmDelete({ modal, open, error, busy, send }) {
  const { type, id, label } = modal;
  const info = {
    userDelete:
      "Akses masuk dan sesi akun ini akan dicabut. Profil dan riwayat pasien tetap tersimpan.",
    deletePatient:
      "Profil pasien akan dihapus permanen. Pasien yang masih mempunyai akun atau kunjungan tidak dapat dihapus.",
    deleteVisit:
      "Seluruh kunjungan ini, termasuk data antrean, rekam medis, tagihan dan pembayaran terkait, akan dihapus permanen.",
    deleteRecord:
      "Catatan SOAP, resep, odontogram, dan tagihan yang belum dibayar akan dihapus. Status kembali ke Diperiksa.",
    deleteBill:
      "Tagihan dan catatan pembayaran akan dihapus dari laporan. Rekam medis tetap tersimpan. Tindakan ini tidak mengembalikan uang.",
  };
  return (
    <div className="overlay">
      <section
        className="dialog"
        role="alertdialog"
        aria-label="Konfirmasi hapus"
      >
        <h2>Hapus {label}?</h2>
        <p className="my-4">{info[type]}</p>
        {error && (
          <p role="alert" className="text-red-700 mb-3">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button className="soft" disabled={busy} onClick={() => open(null)}>
            Batal
          </button>
          <button
            style={{ background: "#bc3047" }}
            disabled={busy}
            onClick={() => send(type, id)}
          >
            Ya, hapus
          </button>
        </div>
      </section>
    </div>
  );
}
export function VisitActions({ page, v, p, open }) {
  const [kind, type, label] =
    page === 4
      ? ["editRecord", "deleteRecord", "rekam medis"]
      : page === 5
        ? ["editBill", "deleteBill", "tagihan"]
        : ["editVisit", "deleteVisit", "kunjungan"];
  return (
    <RowActions
      open={open}
      edit={{ kind, v, p }}
      remove={{
        type,
        id: v.id,
        label:
          label +
          " " +
          p.name +
          " · " +
          (page === 4 ? (v.record?.examDate ?? v.date) : v.date) +
          " " +
          v.time,
      }}
    />
  );
}

import { useEffect, useState, useRef } from "react";
import { Bell, BellRing, X } from "lucide-react";
async function save(action, subscription) {
  const r = await fetch("/api/notifications", {
    method: "POST",
    headers: { "X-Clinic": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ action, subscription }),
  });
  if (!r.ok) throw Error();
  return (await r.json()).enabled;
}
export async function stopPush() {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (sub) {
    try {
      await save("disable", sub);
    } finally {
      await sub.unsubscribe();
    }
  }
}
export default function Notifications({ snap }) {
  const dialog = useRef(null);
  const [enabled, set] = useState(false),
    [message, note] = useState(""),
    [busy, lock] = useState(false);
  const [supported, allow] = useState(false);
  useEffect(() => {
    if (
      !snap.pushKey ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    )
      return;
    allow(true);
    let active = true;
    navigator.serviceWorker.ready
      .then(async (reg) => {
        const sub = await reg.pushManager.getSubscription();
        if (!sub || !active) return;
        const registered = await save("status", sub);
        if (active) set(registered);
      })
      .catch(() => note("Status belum dapat diperiksa. Coba lagi."));
    return () => {
      active = false;
    };
  }, [snap.email, snap.pushKey]);
  async function toggle() {
    lock(true);
    note("");
    try {
      if (enabled) {
        await stopPush();
        set(false);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        note(
          "Izinkan notifikasi untuk aplikasi ini di pengaturan perangkat atau browser.",
        );
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg?.active) {
        note("Aplikasi sedang disiapkan. Muat ulang lalu coba lagi.");
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: snap.pushKey,
      });
      set(await save("enable", sub));
    } catch {
      note(
        "Notifikasi belum dapat diubah. Periksa izin dan koneksi atau masuk kembali.",
      );
    } finally {
      lock(false);
    }
  }
  if (!snap.pushKey) return null;
  return (
    <>
      <button
        aria-label="Notifikasi"
        title="Notifikasi"
        className="clinicBell"
        onClick={() => dialog.current.showModal()}
      >
        {enabled ? <BellRing /> : <Bell />}
      </button>
      <dialog
        ref={dialog}
        className="installHelp"
        aria-label="Pengaturan notifikasi"
      >
        <div className="row">
          <h2>Notifikasi</h2>
          <button
            aria-label="Tutup notifikasi"
            className="plain"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <p className="my-4">
          {snap.role === "pasien"
            ? "Pengingat janji temu sekitar pukul 06.00 WIB, termasuk jadwal pagi berikutnya sebelum pukul 07.00. Janji terdekat yang baru dibuat juga diingatkan langsung."
            : "Dapatkan pemberitahuan saat ada pasien baru atau janji temu baru."}
        </p>
        {supported ? (
          <>
            <p role="status">
              {enabled ? "Aktif di perangkat ini" : "Nonaktif di perangkat ini"}
            </p>
            <p className="my-3 text-sm">
              Gunakan perangkat pribadi. Notifikasi dapat terlihat di layar
              terkunci. Keluar dari akun akan menonaktifkannya.
            </p>
            <button className="w-full" disabled={busy} onClick={toggle}>
              {busy
                ? "Memproses…"
                : enabled
                  ? "Nonaktifkan notifikasi"
                  : "Aktifkan notifikasi"}
            </button>
          </>
        ) : (
          <p>
            Gunakan browser yang mendukung Web Push. Di iPhone atau iPad, buka
            aplikasi dari Layar Utama pada iOS atau iPadOS 16.4 ke atas.
          </p>
        )}
        {message && (
          <p className="mt-3" role="alert">
            {message}
          </p>
        )}
      </dialog>
    </>
  );
}

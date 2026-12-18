"use client";
import { createContext, useContext, useState, useRef, useEffect } from "react";
import { Download, X } from "lucide-react";
const InstallContext = createContext(null);
export function InstallProvider({ children }) {
  const [installed, setInstalled] = useState(false);
  const promptRef = useRef(null);
  const dialog = useRef(null);
  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const sync = () => setInstalled(mode.matches || !!navigator.standalone);
    sync();
    function capture(e) {
      e.preventDefault();
      promptRef.current = e;
    }
    function complete() {
      setInstalled(true);
      promptRef.current = null;
      dialog.current?.close();
    }
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    mode.addEventListener("change", sync);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => console.warn("Mode offline tidak tersedia."));
    return () => {
      mode.removeEventListener("change", sync);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);
  async function install() {
    const event = promptRef.current;
    if (event) {
      promptRef.current = null;
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice.outcome === "accepted") setInstalled(true);
        return;
      } catch {}
    }
    dialog.current?.showModal();
  }
  return (
    <InstallContext.Provider value={installed ? null : install}>
      {children}
      <dialog
        className="installHelp"
        ref={dialog}
        aria-labelledby="installTitle"
      >
        <div className="row">
          <h2 id="installTitle">Instal aplikasi klinik</h2>
          <button
            type="button"
            className="plain"
            aria-label="Tutup panduan"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <img
          src="/icons/clinic-192.png"
          alt=""
          width="88"
          className="mx-auto"
        />
        <h3>Android · Chrome</h3>
        <p>
          Buka menu ⋮ lalu pilih Tambahkan ke layar utama dan Instal aplikasi.
        </p>
        <h3>iPhone atau iPad · Safari</h3>
        <p>
          Pilih Bagikan → Tambahkan ke Layar Utama. Aktifkan Buka sebagai App
          jika tersedia, lalu pilih Tambah.
        </p>
        <h3>Laptop atau PC · Chrome dan Edge</h3>
        <p>
          Pilih ikon instal di bilah alamat atau cari opsi instal aplikasi di
          menu browser.
        </p>
        <h3>Mac · Safari</h3>
        <p>Pilih File → Tambahkan ke Dock.</p>
        <p className="mt-5 text-sm text-slate-600">
          Gunakan browser utama perangkat. Aplikasi memerlukan internet untuk
          masuk dan mengakses layanan klinik.
        </p>
      </dialog>
    </InstallContext.Provider>
  );
}
export default function Install() {
  const install = useContext(InstallContext);
  return install ? (
    <button type="button" onClick={install} className="installClinic">
      <Download size={17} />
      Instal aplikasi
    </button>
  ) : null;
}

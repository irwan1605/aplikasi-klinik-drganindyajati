import "./globals.css";
import "./shared/modules.css";
import "./responsive.css";
import { InstallProvider } from "./Install";
import "./install.css";
import "./odontogram.css";
import "./inventory/invoice.css";
export const viewport = { themeColor: "#064892" };
export const metadata = {
  other: { "apple-mobile-web-app-capable": "yes" },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Klinik Gigi",
    statusBarStyle: "default",
  },
  icons: {
    apple: { url: "/icons/apple.png", sizes: "180x180", type: "image/png" },
    icon: { url: "/Logo.png", type: "image/png" },
  },
  title: "Klinik Gigi Drg. Anindyajati | Klinik Terpadu",
};
export default function Layout({ children }) {
  return (
    <html lang="id">
      <body>
        <InstallProvider>{children}</InstallProvider>
      </body>
    </html>
  );
}

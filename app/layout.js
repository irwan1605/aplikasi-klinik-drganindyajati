import "./globals.css";
import "./shared/modules.css";
export const metadata = {
  icons: { icon: { url: "/Logo.png", type: "image/png" } },
  title: "Klinik Gigi Drg. Anindyajati | Klinik Terpadu",
};
export default function Layout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

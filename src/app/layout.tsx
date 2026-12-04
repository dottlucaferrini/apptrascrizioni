import type { Metadata, Viewport } from "next";
// Brand font, served by the app itself (no requests to Google).
import "@fontsource/titillium-web/400.css";
import "@fontsource/titillium-web/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Trascrizione audio | Fiscolab Studio",
  description: "Carica un file audio e ottieni la trascrizione.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the bottom action bar respect the iPhone home indicator (safe-area insets).
  viewportFit: "cover",
  // Same value as --color-primary in globals.css (CSS variables cannot be used here).
  themeColor: "#2c7396",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}

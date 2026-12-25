import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kesaya",
  description: "Kparịta ụka na Kesaya — an Igbo-only language model built with GENESIS-50.",
};

export const viewport: Viewport = {
  themeColor: "#212121",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ig">
      <body>{children}</body>
    </html>
  );
}

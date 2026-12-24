import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kesaya · Igbo AI",
  description: "Kparịta ụka na Kesaya — an Igbo-only language model built with the GENESIS-50 framework.",
};

export const viewport: Viewport = {
  themeColor: "#0f1412",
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

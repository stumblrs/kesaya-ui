import type { Metadata, Viewport } from "next";
import InstallPrompt from "./components/InstallPrompt";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kesaya · Igbo AI",
  description: "Kparịta ụka na Kesaya — an Igbo-only language model built with GENESIS-50.",
  appleWebApp: {
    capable: true,
    title: "Kesaya",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#121c1a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ig">
      <body>
        {children}
        <InstallPrompt />
      </body>
    </html>
  );
}

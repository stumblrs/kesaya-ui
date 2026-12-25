import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kesaya · Igbo AI",
    short_name: "Kesaya",
    description: "Kparịta ụka na Kesaya — an Igbo-only AI language model built with GENESIS-50.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#121c1a",
    theme_color: "#121c1a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

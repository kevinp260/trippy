import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trippy",
    short_name: "Trippy",
    description: "Timeline-first travel planning for your personal trips.",
    start_url: "/globe",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f9fc",
    theme_color: "#0788b7",
    categories: ["travel", "productivity"],
    icons: [
      {
        src: "/pwa/trippy-mark.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/pwa/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/trippy-maskable.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
      {
        src: "/pwa/maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/pwa/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Globe",
        short_name: "Globe",
        description: "Open your travel globe.",
        url: "/globe",
        icons: [{ src: "/pwa/trippy-mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
      {
        name: "Today",
        short_name: "Today",
        description: "Open today’s timeline.",
        url: "/today",
        icons: [{ src: "/pwa/trippy-mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
      {
        name: "Trips",
        short_name: "Trips",
        description: "Open your trips.",
        url: "/trips",
        icons: [{ src: "/pwa/trippy-mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
    ],
  };
}

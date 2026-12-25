import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trippy",
    short_name: "Trippy",
    description: "Timeline-first travel planning for your personal trips.",
    // An app installed before this opened on the globe; the id keeps it the same app.
    id: "/globe",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b4f71",
    theme_color: "#0b4f71",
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
        name: "Now",
        short_name: "Now",
        description: "Open the trip that matters now.",
        url: "/today",
        icons: [{ src: "/pwa/trippy-mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
      {
        name: "Trips",
        short_name: "Trips",
        description: "Open your trips and the globe.",
        url: "/trips",
        icons: [{ src: "/pwa/trippy-mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
      {
        name: "Add",
        short_name: "Add",
        description: "Add to the trip that matters now.",
        url: "/today?open=add",
        icons: [{ src: "/pwa/trippy-mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
    ],
  };
}

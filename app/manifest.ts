import type { MetadataRoute } from "next";

/** Makes the mobile app installable from the phone's browser. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Job To Go",
    short_name: "Job To Go",
    start_url: "/app",
    display: "standalone",
    background_color: "#f5f7fb",
    theme_color: "#123035",
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

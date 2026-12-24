import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "TrustSeal Wallet", short_name: "TrustSeal", start_url: "/wallet", display: "standalone", background_color: "#f8faf7", theme_color: "#1e3a8a", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}

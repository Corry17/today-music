import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "今日听见 · 私人音乐心情日记", short_name: "今日听见", lang: "zh-CN",
    description: "听见音乐，也听见自己。", start_url: "/", scope: "/", display: "standalone",
    background_color: "#f8f7f2", theme_color: "#f8f7f2",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}

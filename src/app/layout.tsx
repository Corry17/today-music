import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "今日听见 · 听见音乐，也听见自己",
  description: "从最近听的歌里，找到一句今天想对自己说的话。一个温柔、私人的音乐心情角落。",
  applicationName: "今日听见",
  appleWebApp: { capable: true, title: "今日听见", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f8f7f2" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body><a className="sr-only focus:not-sr-only" href="#main-content">跳转到正文</a>{children}</body></html>;
}

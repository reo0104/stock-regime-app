import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HUE Regime Chart | 株価チャート相場レジーム自動色分け",
  description:
    "時系列セグメンテーションライブラリ HUE (tshue) により株価の相場レジームを自動分割し、ローソク足チャートの背景を状態ごとに色分け表示するダッシュボード",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className="dark">
      <body className="min-h-screen bg-[#0b1120] text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}

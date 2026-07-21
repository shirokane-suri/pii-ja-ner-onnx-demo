import type { Metadata } from "next";
import "./globals.css";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://pii-ja-ner-onnx-demo.chase0213.chatgpt.site";

export const metadata: Metadata = {
  title: "PII-JA NER — 日本語個人情報検出モデル デモ",
  description: "pii-ja-ner-onnxをONNX Runtime WebのWasm / WebGPUで試せるブラウザデモ。日本語テキストのPII候補を端末内で検出します。",
  metadataBase: new URL(siteUrl),
  alternates: { canonical: "/" },
  openGraph: {
    title: "PII-JA NER — Browser Inference Demo",
    description: "日本語の個人情報を、ブラウザの中で。",
    type: "website",
    locale: "ja_JP",
    images: [{ url: "/og.png", width: 1536, height: 1024, alt: "PII-JA NER ブラウザ推論デモ" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "PII-JA NER — Browser Inference Demo",
    description: "日本語の個人情報を、ブラウザの中で。",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}

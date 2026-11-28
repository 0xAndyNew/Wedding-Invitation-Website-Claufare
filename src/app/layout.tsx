import type { Metadata } from "next";
import { preload } from "react-dom";
import { Be_Vietnam_Pro, Dancing_Script, Playfair_Display } from "next/font/google";
import { HERO_PRELOAD_MODELS } from "@/world/modelAssets";
import "./globals.css";

const sansFont = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-vn",
});

const serifFont = Playfair_Display({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif-vn",
});

const scriptFont = Dancing_Script({
  subsets: ["latin", "vietnamese"],
  weight: ["700"],
  variable: "--font-script-wedding",
});

export const metadata: Metadata = {
  title: "Thiệp Cưới 3D | Xuân Hiếu & Minh Anh",
  description:
    "Không gian tiệc cưới 3D tương tác tông Xanh Dương Phấn & Trắng Ngọc Trai — Cổng Vòm Hoa, Hòm Phong Bì QR, Mâm Cỗ VIP & Lễ Đường.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  for (const href of HERO_PRELOAD_MODELS) {
    preload(href, { as: "fetch", crossOrigin: "anonymous" });
  }

  return (
    <html lang="vi" className={`${sansFont.variable} ${serifFont.variable} ${scriptFont.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}

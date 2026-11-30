import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Sans_Devanagari, Noto_Sans_Tamil, Noto_Sans_Oriya } from "next/font/google";
import "./globals.css";

const noto = Noto_Sans({ subsets: ["latin"], variable: "--font-noto", weight: ["400", "600", "800"] });
const deva = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva", weight: ["400", "600", "800"] });
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil", weight: ["400", "600", "800"] });
const oriya = Noto_Sans_Oriya({ subsets: ["oriya"], variable: "--font-oriya", weight: ["400", "600", "800"] });

export const metadata: Metadata = {
  title: "Suno Sarkar — आप बोलो, सरकार सुनेगी",
  description: "Voice-first assistant that turns speech into completed government and financial forms.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fff8ee" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi">
      <body className={`${noto.variable} ${deva.variable} ${tamil.variable} ${oriya.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}

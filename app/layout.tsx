import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./styles/tokens.css";
import "./styles/animations.css";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0B0D12",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: "Review Card Hantic",
  description: "Sistem manajemen dan redirect kartu NFC/QR ke Google Review dan Instagram toko.",
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${inter.variable} ${inter.className}`}>
      <body className={`${inter.className} bg-canvas font-sans text-ink antialiased selection:bg-indigo-500/30 selection:text-ink`}>
        {children}
      </body>
    </html>
  );
}

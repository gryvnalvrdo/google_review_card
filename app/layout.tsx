import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import "./styles/tokens.css";
import "./styles/animations.css";
import "./globals.css";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Review Card Hantic",
  description: "Sistem manajemen dan redirect kartu NFC/QR ke Google Review dan Instagram toko.",
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${roboto.variable} ${roboto.className}`}>
      <body className={`${roboto.className} bg-canvas font-sans text-ink antialiased selection:bg-indigo-500/30 selection:text-ink`}>
        {children}
      </body>
    </html>
  );
}

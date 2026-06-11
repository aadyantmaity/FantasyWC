import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/nav";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "World Cup Fantasy 2026",
  description:
    "Snake-draft fantasy for the 2026 FIFA World Cup. Weekly head-to-head, private leagues of 5–8 managers.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans antialiased bg-zinc-950 text-zinc-100`}>
        <Nav />
        <main className="min-h-screen">{children}</main>
      </body>
    </html>
  );
}

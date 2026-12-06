import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SmartPOS",
  description: "Sistem point of sale untuk usaha F&B Indonesia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

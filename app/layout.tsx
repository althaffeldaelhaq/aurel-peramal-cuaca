import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "AurelPeramalCuaca — Kenali Cuaca, Rencanakan Harimu",
  description:
    "AurelPeramalCuaca adalah platform informasi cuaca dengan radar interaktif, prakiraan, webcam, kualitas udara, dan AI Weather Assistant.",
  applicationName: "AurelPeramalCuaca",
  keywords: [
    "cuaca",
    "prakiraan cuaca",
    "radar cuaca",
    "cuaca Indonesia",
    "AurelPeramalCuaca",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
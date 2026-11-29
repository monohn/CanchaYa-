import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CanchaYa · Tu próximo partido en Ica",
  description: "Encuentra tu cancha y organiza tu próximo partido en Ica.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  );
}

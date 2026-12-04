import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EscudoPay · Custodia en Stellar Testnet",
  description: "Consulta órdenes de custodia y opera con Freighter en Stellar Soroban Testnet.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

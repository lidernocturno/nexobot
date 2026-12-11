import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NexoBot AI",
  description: "Chatbot de ventas inteligente para tu negocio — demo",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

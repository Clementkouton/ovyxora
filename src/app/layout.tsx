import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { NexoraChatbot } from "@/components/ai/nexora-chatbot";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "NEXORA — Gérez votre entreprise intelligemment",
    template: "%s · NEXORA",
  },
  description:
    "NEXORA réunit le recrutement (Talent AI), la facturation (CashFlow AI), les rendez-vous (BooklyPro) et un copilote IA dans une seule plateforme pensée pour les entreprises.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {/* Assistant NEXORA AI — disponible partout, persistant sur Neon */}
        <NexoraChatbot />
      </body>
    </html>
  );
}

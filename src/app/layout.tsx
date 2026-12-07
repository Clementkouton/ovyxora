import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { OvyxoraChatbot } from "@/components/ai/ovyxora-chatbot";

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
    default: "OVYXORA — Gérez votre entreprise intelligemment",
    template: "%s · OVYXORA",
  },
  description:
    "OVYXORA réunit le recrutement (Talent AI), la facturation (CashFlow AI), les rendez-vous (BooklyPro) et un copilote IA dans une seule plateforme pensée pour les entreprises.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {/* Assistant OVYXORA AI — disponible partout, persistant sur Neon */}
        <OvyxoraChatbot />
      </body>
    </html>
  );
}

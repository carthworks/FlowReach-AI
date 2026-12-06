import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import AppFooter from "@/components/AppFooter";
import ToastViewport from "@/components/Toast";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "FlowReach AI · MIN MURASU",
  description: "WhatsApp workflow automation",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body suppressHydrationWarning className="flex min-h-screen flex-col font-sans">
        <div className="flex-1">{children}</div>
        <AppFooter />
        <ToastViewport />
      </body>
    </html>
  );
}

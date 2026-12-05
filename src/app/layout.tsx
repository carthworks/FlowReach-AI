import type { Metadata } from "next";
import "./globals.css";
import AppFooter from "@/components/AppFooter";

export const metadata: Metadata = {
  title: "FlowReach AI · MIN MURASU",
  description: "WhatsApp workflow automation",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className="flex min-h-screen flex-col">
        <div className="flex-1">{children}</div>
        <AppFooter />
      </body>
    </html>
  );
}

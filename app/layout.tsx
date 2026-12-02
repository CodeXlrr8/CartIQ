import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CartIQ — Smart Shopping Intelligence",
  description: "Smart Shopping Intelligence: Before You Buy, After You Pay.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} dark`}>
      <body className="min-h-screen bg-cq-bg text-cq-text font-sans antialiased selection:bg-cq-red/25 selection:text-cq-text">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

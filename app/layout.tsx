import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ModeProvider } from "@/components/layout/DataMode";
import { AppShell } from "@/components/layout/AppShell";
import { resolveMetadataBase } from "@/lib/siteUrl";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: "CartIQ — Smart Shopping Intelligence",
    template: "%s | CartIQ",
  },
  description:
    "Smart Shopping Intelligence: Before You Buy, After You Pay. Track prices, catch fake hikes, and protect your purchases.",
  keywords: "cartiq, shopping, price tracker, arbitrage, warranty, refund",
  authors: [{ name: "CartIQ" }],
  openGraph: {
    title: "CartIQ — Smart Shopping Intelligence",
    description:
      "Smart Shopping Intelligence: Before You Buy, After You Pay. Track prices, catch fake hikes, and protect your purchases.",
    images: [
      {
        url: "/favicon.ico",
        width: 512,
        height: 512,
        type: "image/x-icon",
      },
    ],
    locale: "en_US",
    siteName: "CartIQ",
  },
  icons: {
    icon: ["/favicon.ico"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} dark`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-cq-bg text-cq-text font-sans antialiased selection:bg-cq-red/25 selection:text-cq-text">
        <ModeProvider mode={process.env.DATA_MODE==="live" && process.env.SERPAPI_KEY?.trim() ? "live" : "demo"}><AppShell>{children}</AppShell></ModeProvider>
      </body>
    </html>
  );
}
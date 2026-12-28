import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { DemoBar } from "@/components/demo-bar"
import { AuthProvider } from "@/contexts/auth-context";
import { Connection } from "@/components/connection"
import { QueryProvider } from "@/components/providers/query-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Unwise",
  description: "A mobile-first expense splitting app",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "Unwise" },
};

const SERVER = process.env.NEXT_PUBLIC_BACKEND_URL && new URL(process.env.NEXT_PUBLIC_BACKEND_URL).origin

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      {/* Every page asks the server something as soon as it has started. */}
      <head>{SERVER && <link rel="preconnect" href={SERVER} crossOrigin="anonymous" />}</head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <AuthProvider>
          <QueryProvider>
            <DemoBar />
            <Connection />
            {children}
            <Toaster position="top-center" />
          </QueryProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

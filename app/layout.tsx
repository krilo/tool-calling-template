import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const lars = localFont({
  src: [
    { path: "./fonts/Lars-Regular.woff2", weight: "400" },
    { path: "./fonts/Lars-Medium.woff2", weight: "500" },
  ],
  variable: "--font-lars",
  adjustFontFallback: false,
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Event Copilot",
  description: "Find tech and AI events and turn them into a proposal",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={lars.variable}>
      <body className="antialiased isolate">{children}</body>
    </html>
  );
}

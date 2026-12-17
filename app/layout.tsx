import type { Metadata } from "next";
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
      <head>
        {/* eslint-disable-next-line @next/next/no-css-tags -- Keep experimental carousel selectors out of Turbopack. */}
        <link rel="stylesheet" href="/event-pagination.css" />
      </head>
      <body className="antialiased root">{children}</body>
    </html>
  );
}

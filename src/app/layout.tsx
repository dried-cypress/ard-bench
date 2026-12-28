import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ard-bench — Interactive Circuit Simulator & Learning Academy",
  description:
    "Interactive browser-based circuit simulator with 56+ components, live MNA physics, oscilloscope, 21 hands-on Learning Academy quests, and MCP v2.0 AI builder.",
  openGraph: {
    title: "ard-bench — Interactive Circuit Simulator & Learning Academy",
    description:
      "Build, wire & simulate real circuits in your browser with 56+ components, 21 Learning Academy quests.",
    siteName: "ard-bench",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Source+Serif+4:opsz,wght@8..60,400..700&display=swap" />
      </head>
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import { Caveat, Fraunces, Nunito, Quicksand } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FAF7F2",
} as const;

const headingFont = Quicksand({
  variable: "--font-quicksand",
  subsets: ["latin"],
});

const bodyFont = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const handwritingFont = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
});

const storybookFont = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.KINDE_SITE_URL || "http://localhost:3000"
  ),
  title: "Replay",
  description: "A cozy journal for the moments that make a life.",
  openGraph: {
    title: "Replay — Your life, remembered",
    description: "A cozy journal for the moments that make a life.",
    type: "website",
    siteName: "Replay",
    images: [
      {
        url: "/brand/replay-og-cover.png",
        width: 1536,
        height: 864,
        alt: "Replay — your life, remembered",
      },
    ],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${headingFont.variable} ${bodyFont.variable} ${handwritingFont.variable} ${storybookFont.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

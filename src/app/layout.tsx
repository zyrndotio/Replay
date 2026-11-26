import type { Metadata } from "next";
import { Caveat, Fraunces, Nunito, Quicksand } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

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
  title: "Replay",
  description: "Replay application",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${headingFont.variable} ${bodyFont.variable} ${handwritingFont.variable} ${storybookFont.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

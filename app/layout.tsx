import type { Metadata } from "next";
import { Libre_Franklin } from "next/font/google";
import { Footer } from "@/components/footer";
import { LocalGame } from "@/lib/local/provider";
import "./globals.css";

const franklin = Libre_Franklin({ subsets: ["latin"], variable: "--font-franklin" });

export const metadata: Metadata = {
  title: { default: "Ten Percent", template: "%s · Ten Percent" },
  description: "Run a Hollywood talent agency. Real actors, fictional films.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${franklin.variable} flex min-h-screen flex-col font-sans text-ink antialiased`}>
        <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[10px] focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg">Skip to content</a>
        <div id="content" tabIndex={-1} className="flex-1 outline-none">
          <LocalGame>{children}</LocalGame>
        </div>
        <Footer />
      </body>
    </html>
  );
}

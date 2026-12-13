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
        <div className="flex-1">
          <LocalGame>{children}</LocalGame>
        </div>
        <Footer />
      </body>
    </html>
  );
}

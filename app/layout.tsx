import type { Metadata } from "next";
import { env } from "cloudflare:workers";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { TurnstileProvider } from "./turnstile-challenge";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "My Job Agent",
  description: "Find remote tech roles and plan your next career move.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TurnstileProvider siteKey={(env as { TURNSTILE_SITE_KEY?: string }).TURNSTILE_SITE_KEY ?? ""}>
          {children}
        </TurnstileProvider>
      </body>
    </html>
  );
}

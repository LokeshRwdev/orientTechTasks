import type { Metadata, Viewport } from "next";
import {
  Afacad_Flux,
  Instrument_Sans,
  Source_Code_Pro,
} from "next/font/google";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";
import { GlobalProgressBar } from "@/components/providers/GlobalProgressBar";
import { PwaInstallPrompt } from "@/components/providers/PwaInstallPrompt";
import "./globals.css";

const afacadFlux = Afacad_Flux({
  variable: "--font-afacad-flux",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const sourceCodePro = Source_Code_Pro({
  variable: "--font-source-code-pro",
  subsets: ["latin"],
  weight: ["500"],
});

export const metadata: Metadata = {
  title: {
    default: "OTgrip Tasks — Team Task & Responsibility Hub",
    template: "%s — OTgrip Tasks",
  },
  description:
    "Company task, role, and responsibility management platform built with Next.js and Supabase.",
  applicationName: "OTgrip Tasks",
  appleWebApp: {
    capable: true,
    title: "OTgrip Tasks",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/pwa/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#A33E00",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${afacadFlux.variable} ${instrumentSans.variable} ${sourceCodePro.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body antialiased">
        <ThemeProvider>
          <QueryProvider>
            <ToastProvider>
              {children}
              <GlobalProgressBar />
              <PwaInstallPrompt />
            </ToastProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

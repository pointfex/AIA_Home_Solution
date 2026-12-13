import type { Metadata } from "next";
import {
  Cormorant_Garamond,
  Geist,
  Hind_Siliguri,
  Manrope,
} from "next/font/google";
import { dictionaries } from "@/lib/i18n";
import { company } from "@/lib/public-content";
import { brandingDefaults } from "@/lib/branding";
import { ThemeInitialization } from "@/components/site/theme-initialization";
import { BrandPreloader } from "@/components/site/brand-preloader";
import { FloatingTools } from "@/components/site/floating-tools";
import { NavigationScroll } from "@/components/site/navigation-scroll";
import { PublishedFrame } from "@/components/site/published-frame";
import { Suspense } from "react";
import "./globals.css";
import "./refinements.css";
import "./business.css";
import "./branding.css";
import "./public-updates.css";
import "./design-tokens.css";
import "@/components/site/storefront.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const editorial = Cormorant_Garamond({
  variable: "--font-editorial",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

// Private customer-entered text can contain Bengali and must render in PDFs.
const documentFallback = Hind_Siliguri({
  variable: "--font-document-fallback",
  subsets: ["bengali"],
  weight: ["400", "500", "600"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: company.name,
    template: `%s | ${company.name}`,
  },
  description:
    "Home and commercial solutions in Bangladesh: lighting, automation, security, audio, and digital setup.",
  applicationName: company.name,
  icons: {
    icon: [
      { url: brandingDefaults.favicon.light.src, type: "image/png", sizes: "32x32", media: "(prefers-color-scheme: light)" },
      { url: brandingDefaults.favicon.dark.src, type: "image/png", sizes: "32x32", media: "(prefers-color-scheme: dark)" },
    ],
    shortcut: brandingDefaults.favicon.fallback,
    apple: [{ url: brandingDefaults.favicon.apple.src, sizes: "180x180", type: "image/png" }],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${geistSans.variable} ${editorial.variable} ${documentFallback.variable} h-full antialiased`}
      suppressHydrationWarning
      data-scroll-behavior="smooth"
    >
      <head>
        <ThemeInitialization />
      </head>
      <body className="min-h-full" suppressHydrationWarning>
        <BrandPreloader />
        <a className="skip-link" href="#main-content">
          {dictionaries.en.skip}
        </a>
        <Suspense fallback={null}><PublishedFrame>{children}
        <Suspense fallback={null}>
          <NavigationScroll />
        </Suspense>
        <Suspense fallback={null}><FloatingTools /></Suspense></PublishedFrame></Suspense>
      </body>
    </html>
  );
}

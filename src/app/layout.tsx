import type { Metadata, Viewport } from "next";
import { Caveat, Inter, Plus_Jakarta_Sans, Noto_Sans_Devanagari } from "next/font/google";
import { getPublicSupabaseEnv } from "@/lib/supabase/env";
import "./globals.css";

export const dynamic = "force-dynamic";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: ["500", "600", "700"] });
const devanagari = Noto_Sans_Devanagari({ variable: "--font-devanagari", subsets: ["devanagari"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://thryeveos.thryeve.com"),
  title: { default: "Thryeve OS — From Idea to a Profitable, Loan-Free Business", template: "%s · Thryeve OS" },
  description:
    "Thryeve OS is your complete business launch and growth platform — from discovery and demand validation to loan support, launch, growth, and faster loan repayment.",
  icons: {
    icon: [
      { url: "/images/thryeve-mark.png", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/favicon.ico",
    apple: "/images/thryeve-mark.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Thryeve OS",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0d1839" },
    { media: "(prefers-color-scheme: dark)", color: "#070b1a" },
  ],
};

const themeScript = `try{var t=localStorage.getItem('thryeve-theme');if(t==='dark'){document.documentElement.dataset.theme='dark'}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  const publicSupabaseEnv = getPublicSupabaseEnv();
  const publicEnvScript = `window.__THRYEVE_PUBLIC_ENV__=${JSON.stringify(publicSupabaseEnv).replace(/</g, "\\u003c")};`;

  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${jakarta.variable} ${caveat.variable} ${devanagari.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: publicEnvScript + themeScript }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

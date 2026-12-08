import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "~/components/theme-provider";
import { Header } from "~/components/header";
import { publicSiteUrl } from "~/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const mono = JetBrains_Mono({
  variable: "--font-mono-ui",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Capinned — AI Video Caption Studio",
    template: "%s · Capinned",
  },
  description:
    "Clean, local AI video caption studio with Tagalog/Taglish speech recognition, animated subtitle styles, and instant MP4/SRT/VTT/ASS exports.",
  metadataBase: publicSiteUrl,
  applicationName: "Capinned",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${jakarta.variable} ${mono.variable}`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Anton&family=Bangers&family=Bebas+Neue&family=Cinzel:wght@400;700;900&family=Fugaz+One&family=Inter:ital,wght@0,300..900;1,300..900&family=JetBrains+Mono:ital,wght@0,300..800;1,300..800&family=Montserrat:ital,wght@0,300..900;1,300..900&family=Orbitron:wght@500;700;900&family=Outfit:wght@300..900&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,400..900;1,400..900&family=Plus+Jakarta+Sans:ital,wght@0,300..800;1,300..800&family=Poppins:ital,wght@0,300..900;1,300..900&family=Rubik:ital,wght@0,400..900;1,400..900&family=Space+Grotesk:wght@400..700&family=Syne:wght@400;600;700;800&display=swap"
        />
      </head>
      <body className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          <div className="flex min-h-screen flex-col bg-canvas text-ink">
            <Header />
            <main className="flex-1">{children}</main>
          </div>
          <Toaster
            richColors
            position="bottom-right"
            toastOptions={{
              style: {
                borderRadius: "10px",
                fontFamily: "var(--font-jakarta)",
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { BRAND_FULL_NAME, BRAND_LOGO_PATH } from "@/lib/brand";

export const metadata: Metadata = {
  title: `${BRAND_FULL_NAME} | PDV`,
  description: `Sistema de ponto de venda — ${BRAND_FULL_NAME}`,
  icons: { icon: BRAND_LOGO_PATH },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=Inter:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-background text-text-primary antialiased font-['Inter']">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}

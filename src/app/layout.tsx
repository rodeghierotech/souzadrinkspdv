import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Playfair_Display } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { BRAND_FULL_NAME, BRAND_LOGO_PATH } from "@/lib/brand";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const playfairDisplay = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap", weight: ["400", "600", "700"] });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono", display: "swap", weight: ["400", "500"] });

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
    <html lang="pt-BR" className={`dark ${inter.variable} ${playfairDisplay.variable} ${jetbrainsMono.variable}`}>
      <body className={`${inter.className} bg-background text-text-primary antialiased`}>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}

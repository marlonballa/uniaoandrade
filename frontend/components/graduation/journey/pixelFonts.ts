import { Pixelify_Sans, Press_Start_2P } from "next/font/google";

/** Títulos em fonte de console antigo; textos em pixel legível. Só nas telas de graduação. */
export const pixelTitleFont = Press_Start_2P({
  variable: "--font-pixel-title",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

export const pixelBodyFont = Pixelify_Sans({
  variable: "--font-pixel-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const pixelFontClasses = `${pixelTitleFont.variable} ${pixelBodyFont.variable}`;

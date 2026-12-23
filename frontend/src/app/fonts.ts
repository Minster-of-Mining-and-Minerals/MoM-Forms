import { Noto_Sans, Noto_Sans_Ethiopic } from "next/font/google";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  variable: "--font-noto-sans",
  display: "swap",
});

const notoEthiopic = Noto_Sans_Ethiopic({
  subsets: ["ethiopic"],
  variable: "--font-noto-ethiopic",
  display: "swap",
});

/** For <html>. Both are needed: the "font-sans" setting is ignored when either variable is missing. */
export const fontVariables = `${notoSans.variable} ${notoEthiopic.variable}`;

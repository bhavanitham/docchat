import "./globals.css";
import { Instrument_Sans, Newsreader } from "next/font/google";
const ui = Instrument_Sans({ subsets: ["latin"], variable: "--font-ui" });
const read = Newsreader({ subsets: ["latin"], variable: "--font-read" });
export const metadata = { title: "Ask your documents" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${ui.variable} ${read.variable}`}><body>{children}</body></html>;
}

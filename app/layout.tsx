import type { Metadata, Viewport } from "next";
import "./globals.css";

const description =
  "How much strength did your break cost you, and what weights should you restart with? Learned from your own past breaks in Hevy.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: "Comeback for Hevy",
  description,
  applicationName: "Comeback",
  openGraph: { title: "Comeback for Hevy", description, type: "website" },
  twitter: { card: "summary_large_image", title: "Comeback for Hevy", description },
  appleWebApp: { title: "Comeback", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0d10" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

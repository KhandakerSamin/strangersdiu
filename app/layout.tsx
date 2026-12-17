import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StrangersDIU — Anonymous chat for DIU students",
  description:
    "Chat anonymously with a fellow Daffodil International University student. No login, no name, no photo — just a conversation.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Keyboard resizes the layout instead of pushing/scrolling the page.
  interactiveWidget: "resizes-content",
  themeColor: "#14532d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}

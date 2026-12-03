import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChatSeller | WhatsApp sales assistant",
  description: "A friendly AI shop assistant for your WhatsApp business.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

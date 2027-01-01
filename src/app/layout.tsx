import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PulseSMS — Two-Way SMS Inbox & Simulator",
  description:
    "Modern two-way SMS messaging workspace with built-in local simulator and Twilio-ready provider abstraction.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "ClearDue AI — Receivables workspace",
  description:
    "Track invoices, resolve payment blockers and manage receivables.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

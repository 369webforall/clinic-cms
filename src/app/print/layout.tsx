import type { Metadata } from "next";
import "../globals.css";

export const metadata: Metadata = {
  title: "Print · Clinic CMS",
};

export default function PrintLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-white text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}

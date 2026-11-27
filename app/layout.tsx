import type { Metadata } from "next";
import MainNav from "@/components/MainNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Piano Practice",
  description: "Record and track piano practice takes against Faber method book pieces.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <MainNav />
        <div className="appContent">{children}</div>
      </body>
    </html>
  );
}

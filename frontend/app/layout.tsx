import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/sidebar";

export const metadata: Metadata = {
  title: "Archaeon | Autonomous software archaeology",
  description:
    "Survey, interpret and repair unfamiliar codebases with an evidence-first agent pipeline.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="grain flex h-screen overflow-hidden bg-paper text-ink antialiased">
        <Sidebar />
        <main className="relative z-[2] flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1240px] px-6 py-10 md:px-10 lg:py-12">{children}</div>
          </div>
        </main>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppStateProvider } from "@/components/app-state";
import { DemoControls } from "@/components/demo-controls";
import "./tokens.css";
import "./components.css";
import "./pages.css";

export const metadata: Metadata = {
  title: "ClearPath Review",
  description: "Send lending ads to compliance, see what needs fixing, and get a decision sooner.",
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1b2625" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="cp app">
        <AppStateProvider>
          <DemoControls />
          {children}
        </AppStateProvider>
      </body>
    </html>
  );
}

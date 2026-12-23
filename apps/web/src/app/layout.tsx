import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { LiveSyncProvider } from "@/context/LiveSyncContext";

export const metadata: Metadata = {
  title: "Bfdesk CRM | Multi-Tenant Platform",
  description:
    "Enterprise multi-tenant platform for automated expiry tracking, document compliance, and organization management.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased selection:bg-amber-500 selection:text-black">
        <ThemeProvider>
          <AuthProvider>
            <LiveSyncProvider>{children}</LiveSyncProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

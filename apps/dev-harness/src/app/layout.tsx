import { getServerSession } from "next-auth";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";
import { SkipLink } from "@/components/layout/skip-link";
import { APP_NAME } from "@/lib/brand";
import { secureAuth } from "@/lib/secure-auth";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Secure account and authentication starter for Next.js applications.",
  openGraph: {
    title: APP_NAME,
    description: "Secure account and authentication starter for Next.js applications.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf8f5",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // `getResolvedUIConfig()` applies admin panel config overrides (e.g. `ui.login.twoStep`).
  const uiConfig = await secureAuth.getResolvedUIConfig();
  // Include pending OAuth challenges in the first HTML for extension page-load scans.
  const session = await getServerSession((await secureAuth.getServices()).getAuthOptions());

  return (
    <html lang="en">
      <body className="relative min-h-screen antialiased">
        <SkipLink />
        <Providers
          uiConfig={uiConfig}
          initialSession={session?.twoFactorPending || !session ? session : undefined}
        >
          {children}
        </Providers>
      </body>
    </html>
  );
}

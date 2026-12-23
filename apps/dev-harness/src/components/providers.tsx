"use client";

import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";
import {
  SecureAuthUIProvider,
  type SecureAuthUIPublicConfig,
} from "@tgoliveira/secure-auth/react";

export function Providers({
  children,
  uiConfig,
  initialSession,
}: {
  children: React.ReactNode;
  uiConfig: SecureAuthUIPublicConfig;
  initialSession?: Session | null;
}) {
  const refetchInterval = uiConfig.sessionPolicy.revocationPollIntervalSeconds;

  return (
    <SessionProvider
      session={initialSession}
      refetchInterval={refetchInterval > 0 ? refetchInterval : undefined}
    >
      <SecureAuthUIProvider config={uiConfig}>{children}</SecureAuthUIProvider>
    </SessionProvider>
  );
}

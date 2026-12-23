"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../../primitives/button.js";
import {
  getPasskeyLoginHint,
  PASSKEY_EMAIL_REQUIRED_MESSAGE,
  PASSKEY_LOGIN_CANCELLED_MESSAGE,
  PASSKEY_LOGIN_UNSUPPORTED_MESSAGE,
  readNamedFormField,
} from "@tgoliveira/secure-auth/client";
import {
  getPasskeyLoginUnsupportedMessage,
  isPasskeyLoginSupported,
  signInWithPasskey,
  type PasskeyLoginHooks,
} from "@tgoliveira/secure-auth/react/client";
import { SocialSignIn } from "./social-sign-in.js";

export type LoginPasskeySectionProps = {
  appSlug: string;
  afterLoginPath?: string;
  loginPath?: string;
  loginTwoFactorPath?: string;
  /** Optional browser-only composition hooks for passkey authentication. */
  hooks?: PasskeyLoginHooks;
  /** Render the OAuth provider buttons below the passkey button. Default: true. */
  showSocialSignIn?: boolean;
  /** When true, the email is already captured, so the hint no longer asks for it. */
  emailKnown?: boolean;
  loadTwoFactorDocument?: boolean;
  onPasskeyIntent?: () => void;
};

export type PasskeyLoginCapabilityStatus = "checking" | "supported" | "unsupported";

export function LoginPasskeySection({
  appSlug,
  afterLoginPath = "/dashboard",
  loginPath = "/login",
  loginTwoFactorPath = "/login/2fa?mode=credentials",
  hooks,
  showSocialSignIn = true,
  emailKnown = false,
  loadTwoFactorDocument = false,
  onPasskeyIntent,
}: LoginPasskeySectionProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeyCapability, setPasskeyCapability] =
    useState<PasskeyLoginCapabilityStatus>("checking");

  useEffect(() => {
    setPasskeyCapability(isPasskeyLoginSupported() ? "supported" : "unsupported");
  }, []);

  async function handlePasskeySignIn() {
    if (passkeyCapability !== "supported") {
      setError(PASSKEY_LOGIN_UNSUPPORTED_MESSAGE);
      return;
    }

    setPasskeyLoading(true);
    setError("");

    try {
      const form = document.getElementById("login-credentials-form") as HTMLFormElement | null;
      const trimmedEmail = (form ? readNamedFormField(form, "email") : "").trim();
      const hint = getPasskeyLoginHint(appSlug);
      if (!trimmedEmail && !hint?.credentialId && !hint?.userId) {
        setError(PASSKEY_EMAIL_REQUIRED_MESSAGE);
        return;
      }

      const result = await signInWithPasskey(trimmedEmail ? { email: trimmedEmail } : undefined, {
        appSlug,
        loginPath,
        afterLoginPath,
        loginTwoFactorPath,
        hooks,
      });
      if (result.outcome === "cancelled") {
        setError(PASSKEY_LOGIN_CANCELLED_MESSAGE);
        return;
      }
      if (result.outcome === "unsupported") {
        setError(getPasskeyLoginUnsupportedMessage());
        return;
      }
      if (result.outcome === "requires-two-factor") {
        // A fresh document lets extensions scan the MFA field after WebAuthn.
        if (loadTwoFactorDocument) {
          const target = new URL(result.redirectTo, window.location.href);
          if (target.origin !== window.location.origin) throw new Error("Invalid MFA destination");
          window.location.assign(target.href);
        } else {
          router.push(result.redirectTo);
        }
        return;
      }
      if (result.outcome === "signed-in-integration-failed") {
        setError("Sign-in succeeded, but an additional security step could not be completed.");
        return;
      }
      router.push(result.redirectTo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Passkey sign-in failed");
    } finally {
      setPasskeyLoading(false);
    }
  }

  return (
    <>
      {error && (
        <p className="text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      )}

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-[var(--border)]" />
        </div>
        <div className="relative flex justify-center text-xs uppercase tracking-wide">
          <span className="bg-[var(--card)] px-2 text-[var(--muted)]">or</span>
        </div>
      </div>

      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={passkeyLoading || passkeyCapability !== "supported"}
        aria-busy={passkeyCapability === "checking" || passkeyLoading}
        onPointerEnter={onPasskeyIntent}
        onFocus={onPasskeyIntent}
        onClick={() => {
          onPasskeyIntent?.();
          void handlePasskeySignIn();
        }}
      >
        {passkeyLoading
          ? "Signing in…"
          : passkeyCapability === "checking"
            ? "Checking passkey support…"
            : "Sign in with passkey"}
      </Button>
      {passkeyCapability === "supported" && (
        <p className="text-sm text-[var(--muted)]">
          {emailKnown
            ? "Sign in with the passkey registered to that account."
            : "Enter your email above, then sign in with the passkey registered to that account."}
        </p>
      )}
      {passkeyCapability === "unsupported" && (
        <p className="text-sm text-[var(--muted)]">{PASSKEY_LOGIN_UNSUPPORTED_MESSAGE}</p>
      )}

      {showSocialSignIn && <SocialSignIn afterLoginPath={afterLoginPath} />}
    </>
  );
}

"use client";

import { useEffect, useRef, type FormEvent } from "react";
import Link from "next/link";
import { TwoFactorOtpFields } from "./two-factor-otp-fields.js";
import { cn } from "@tgoliveira/secure-auth/client";

const submitButtonClassName = cn(
  "min-h-11 w-full rounded-[var(--radius)] px-4 py-2.5 text-sm font-medium transition-colors",
  "bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)]"
);

const TWO_FACTOR_ERROR_MESSAGES: Record<string, string> = {
  invalid_code: "Invalid authenticator or backup code",
  invalid_request: "Enter a valid authenticator or backup code",
  unavailable: "Could not verify your code right now. Please try again.",
};

export type TwoFactorLoginFormProps = {
  mode: "credentials" | "oauth";
  errorCode?: string;
  formAction?: string;
  loginPath?: string;
  submitLabel?: string;
  usernameEmail?: string;
};

export function TwoFactorLoginForm({
  mode,
  errorCode,
  formAction = "/login/2fa",
  loginPath = "/login",
  submitLabel = "Continue",
  usernameEmail,
}: TwoFactorLoginFormProps) {
  const message = errorCode ? TWO_FACTOR_ERROR_MESSAGES[errorCode] : undefined;

  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const submitted = useRef(false);
  useEffect(() => {
    const reset = () => { submitted.current = false; timer.current = undefined; };
    reset();
    const restore = (event: PageTransitionEvent) => { if (event.persisted) reset(); };
    window.addEventListener("pageshow", restore);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("pageshow", restore);
    };
  }, [errorCode, formAction, mode]);

  function submitOnce(event: FormEvent<HTMLFormElement>) {
    clearTimeout(timer.current);
    if (event.defaultPrevented) return;
    if (submitted.current) {
      event.preventDefault();
      return;
    }
    submitted.current = true;
  }

  useEffect(() => {
    const form = formRef.current;
    if (!form || !usernameEmail || errorCode) return;
    const expires = Date.now() + 10_000;
    const poll = setInterval(() => {
      if (submitted.current || Date.now() >= expires) {
        clearInterval(poll);
        return;
      }
      if (timer.current === undefined) schedule(form, submitted, timer);
    }, 100);
    return () => clearInterval(poll);
  }, [usernameEmail, errorCode, formAction, mode]);

  function scheduleVerification(event: FormEvent<HTMLFormElement>) {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (!errorCode && event.target instanceof HTMLInputElement && event.target.name === "code") {
      schedule(event.currentTarget, submitted, timer);
    }
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      method="post"
      className="relative space-y-4"
      autoComplete="on"
      onInput={scheduleVerification}
      onChange={scheduleVerification}
      onSubmitCapture={submitOnce}
    >
      <input type="hidden" name="mode" value={mode} />
      <TwoFactorOtpFields usernameEmail={usernameEmail} />

      {message && (
        <p className="text-sm text-[var(--danger)]" role="alert">
          {message}
        </p>
      )}

      <button type="submit" className={submitButtonClassName}>
        {submitLabel}
      </button>

      <p className="text-center text-sm text-[var(--muted)]">
        <Link href={loginPath} className="font-medium text-[var(--primary)] hover:underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

function schedule(
  form: HTMLFormElement,
  submitted: { current: boolean },
  timer: { current: ReturnType<typeof setTimeout> | undefined }
) {
  const ready = () => {
    const code = form.querySelector<HTMLInputElement>('input[name="code"]');
    return !submitted.current && !document.hidden && form.isConnected &&
      !form.querySelector("details[open]") && !form.querySelector<HTMLInputElement>('input[name="backupCode"]:enabled')?.value && code && !code.disabled &&
      /^[0-9]{6}$/.test(code.value);
  };
  if (!ready()) return;
  // Let the password manager submit first, including after a silent fill.
  timer.current = setTimeout(() => {
    timer.current = undefined;
    if (ready()) form.requestSubmit();
  }, 200);
}

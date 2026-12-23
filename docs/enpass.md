# Enpass with Secure-Auth 0.16.1

Install with `npm install @tgoliveira/secure-auth@0.16.1` and commit the lockfile. Remove any local test tarball reference. Verify with `npm ls @tgoliveira/secure-auth`.

## What the package handles

Use the [harness](../apps/dev-harness) as the integration example. Keep the existing WebAuthn handlers and add these props to LoginPage.

```tsx
<LoginPage
  {...loginProps}
  twoStep
  autoSubmitSavedLogin
  initialPasswordStep={params.step === "password"}
/>
```

Resolve searchParams on the server. Render each stage in the initial HTML. Enpass missed fields introduced only after hydration. Initialize SessionProvider with null for a guest or the safe pending session for OAuth MFA. Keep provider tokens server-side. For a credentials challenge, pass the result of `await getLoginTwoFactorInitialUsernameEmail(secureAuth.getServices)` from the server as initialUsernameEmail. Import the helper from `@tgoliveira/secure-auth/next`. Use the pending session email for OAuth.

The first screen offers email and passkey together. Saved email starts a six-second window. Hovering, focusing or choosing passkey cancels automatic advancement. Avoid generic keydown guards because autofill can generate synthetic events. The component reads FormData and carries only the email through sessionStorage to a new document at `?step=password`. Keep passwords and codes out of URLs and storage.

## What changed in LiqSense

The custom challenge needed the following adaptations. Applications using the built-in MFA form can keep its submission logic.

- Navigate to a new document after passkey success when MFA is required. A client-only router transition missed autofill. Keep the pending session until the server verifies the challenge.
- Show a visible read-only email input with type=email, name=username and autocomplete=username. A hidden username failed to identify the matching vault item.
- Use one text input with name=code, inputmode=numeric, autocomplete=one-time-code and maxlength=6. Preserve leading zeros.
- On input, debounce for 200 ms. Call form.requestSubmit() once for six digits. Cancel on edits, submission, unmount, rejection or switch to recovery codes. Guard against concurrent requests and retries. Respect CAPTCHA and always validate on the server.
- Keep a stable trusted HTTPS origin, including the port, across callbacks and WebAuthn. A redirect to port 3003 interrupted autofill in QA. Use the correct RP ID for each host.

## Acceptance checklist

Use separate fictional accounts on distinct test hosts. Unlock the test vault and authorize the Firefox extension. Configure one matching item per site, autofill on page load, sign-in after filling, automatic OTP and passkey management. Register the passkey on the test origin. Keep secrets out of logs and screenshots.

| Scenario | Expected result |
| --- | --- |
| Saved credentials | Email, password and TOTP advance in separate documents. One MFA verification reaches the protected page. |
| Passkey after autofill | Hover or focus within six seconds, wait eight seconds and confirm the choice remains available. Select and confirm in Enpass. No password POST. Complete pending MFA automatically. |
| OAuth callback | Simulate only the provider identity. Exercise the actual callback, pending session, real TOTP verification and protected destination. |
| Negative controls | Reject invalid OTP without a loop. Recovery mode and CAPTCHA retain their normal controls. A pending session cannot access protected data. |

The first three paths ran in the Secure-Auth harness and LiqSense using Firefox 162.0.2, Enpass desktop 6.12.6.2258 and extension 6.11.19.1. Automatic navigation and required passkey choices and confirmations are expected. No extra submit click, injected shortcut or manual reload was needed. Repeat on each consuming app. Browser mocks alone cannot certify extension behavior.

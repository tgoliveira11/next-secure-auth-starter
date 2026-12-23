# Customization

Consumers customize behavior through `createSecureAuth(config)` and `SecureAuthUIProvider` — no file copying required.

**Configuration reference:** [configuration-reference.md](./configuration-reference.md) (env vars, defaults, and TypeScript config paths).

See [apps/consumer-demo](../apps/consumer-demo) for a working minimal integration that uses page wrappers, route wrappers, and `secureAuth.uiConfig` without recreating auth UI.

## UI configuration flow

```text
createSecureAuth({ ui: { ... } })
        ↓
secureAuth.uiConfig  (serializable SecureAuthUIPublicConfig)
        ↓
SecureAuthUIProvider in app layout
        ↓
Package pages via useSecureAuthUi()
```

### Server config

```typescript
export const secureAuth = createSecureAuth({
  db,
  app: { name: "Acme Corp", slug: "acme", baseUrl: "https://app.acme.com" },
  auth: { afterLoginPath: "/dashboard", /* ... */ },
  ui: {
    paths: {
      login: "/login",
      register: "/register",
      account: "/settings/account",
      security: "/settings/security",
      sessions: "/settings/sessions",
    },
    messages: {
      loginTitle: "Sign in to Acme",
      registerTitle: "Create your Acme account",
      securitySettingsTitle: "Security",
    },
    cssVariables: {
      "--sa-brand": "#2563eb",
    },
  },
  passwordPolicy: { enforcement: "warn", minLength: 12 },
});
```

Override `passwordPolicy.minLength` in app env (`AUTH_PASSWORD_MIN_LENGTH`) or TypeScript config. The package merges partial overrides with defaults via `mergePasswordPolicy()` (`minLength` defaults to **12** when omitted). The effective policy is exposed as `secureAuth.passwordPolicy`, `secureAuth.uiConfig.passwordPolicy`, and used consistently by register, reset-password, and change-password flows when `SecureAuthUIProvider` is wired.

`uiConfig` includes resolved `paths`, `messages`, `appSlug`, `appName`, `passwordPolicy`,
`passwordStrength`, and `oauthProviderIds`. It contains **no secrets**, OAuth client IDs, tenant
details, or React nodes — safe to pass from server layout to client provider.

OAuth buttons and registration copy use `oauthProviderIds` on the first client render. There is no
post-hydration request to discover providers. If the provider is omitted or an old/manual config has
no `oauthProviderIds`, social sign-in fails closed. A standalone `SocialSignIn` may receive an
explicit `providerIds` prop.

### Client provider

```tsx
// app/layout.tsx
import { SecureAuthUIProvider } from "@tgoliveira/secure-auth/react";
import { secureAuth } from "@/lib/secure-auth";

export default function RootLayout({ children }) {
  return (
    <SecureAuthUIProvider config={secureAuth.uiConfig}>
      {children}
    </SecureAuthUIProvider>
  );
}
```

With a typical app providers wrapper (e.g. `SessionProvider` + `SecureAuthUIProvider`).

### Per-page overrides

Package pages still accept props that override provider defaults:

```tsx
import { LoginPage } from "@tgoliveira/secure-auth/react";

export default function Page() {
  return <LoginPage title="Welcome back" afterLoginPath="/home" />;
}
```

### Password managers and two-factor login

For an email-first login, pass `twoStep` and `autoSubmitSavedLogin` to
`LoginPage`. Pass `initialPasswordStep={params.step === "password"}` from
the server using the login page search parameters. This offers passkeys on
the first screen and loads a fresh document for password autofill. Only the
email draft is stored in session storage. The initial autofill window lasts
nine seconds. The email step waits six seconds from detection of a valid saved email.
The password screen starts its own six-second passkey choice window once both fields are valid. Pointing at
the passkey button, focusing it or starting sign-in cancels automatic advancement.
After a passkey challenge, MFA opens in a new document. For OAuth, supply
the pending NextAuth session to SessionProvider on the server so the initial
HTML includes the MFA form. CAPTCHA disables this automation.

The login challenge focuses one `autocomplete="one-time-code"` field. Entering or
filling all six digits triggers a native form submission after 200 ms. A prior submit
event cancels that timer. After an error, submit the corrected code manually. Opening
the backup-code section also disables automatic submission. The server still verifies
the challenge and the submitted factor. Extension settings, vault unlock and item
selection remain under the user's control.

### Two-step login page

Set `ui.login.twoStep: true` (or `AUTH_LOGIN_TWO_STEP=true` in your env mapper) to split `/login`
into two steps:

| Step | Shows |
| --- | --- |
| 1 — identify | Email field, **Continue**, forgot password, magic link (when enabled), OAuth providers |
| 2 — authenticate | Email (read-only, with "Use a different email"), password, forgot password, captcha, submit, passkey |

```typescript
createSecureAuth({
  ui: { login: { twoStep: true } },
});
```

Per page:

```tsx
<LoginPage twoStep />
```

The step change is client-side only — the page never asks the server whether an email exists, so it
cannot be used to enumerate accounts. The POST payload and every downstream route are unchanged, and
a `<noscript>` fallback keeps the single-step credentials form usable without JavaScript.

Copy is overridable through `ui.messages`: `loginContinueLabel`, `loginChangeEmailLabel`,
`loginPasswordStepDescription`, `forgotPasswordLinkLabel`.

The same key is admin-overridable at runtime. Feed the provider from
`await secureAuth.getResolvedUIConfig()` to pick up admin panel changes.

### Authenticated-user redirects (guest-only pages)

By default (`0.1.20+`), fully authenticated users are redirected away from `/login`, `/register`, and `/forgot-password` to `authenticatedRedirectPath` (resolved from `auth.authenticatedRedirectPath` → `auth.afterLoginPath` → `ui.paths.afterLogin` → `"/dashboard"`).

```typescript
export const secureAuth = createSecureAuth({
  auth: {
    afterLoginPath: "/dashboard",
    redirectAuthenticatedFromGuestPages: true, // default
    authenticatedRedirectPath: "/dashboard",
  },
});
```

Disable globally:

```typescript
createSecureAuth({ auth: { redirectAuthenticatedFromGuestPages: false } });
```

Disable per page (e.g. account switching):

```tsx
<LoginPage redirectIfAuthenticated={false} />
```

Flow-specific pages (`/login/2fa`, `/login/complete`, `/check-email`, token-based verify/reset) use dedicated guards — see [consumer-authenticated-redirect-migration.md](./consumer-authenticated-redirect-migration.md).

Optional middleware (`@tgoliveira/secure-auth/next/middleware`) adds server-side redirects; client guards remain required.

Helpers: `DEFAULT_AUTH_PATHS`, `resolveAuthPaths()`, `useSecureAuthUi()`.

## Password strength feedback placement

Password strength, validation, and policy feedback render **above** the relevant password field by default across all package pages and forms (`RegisterPage`, `ResetPasswordPage`, change-password settings, and `PasswordStrengthField`).

Configure globally in `createSecureAuth`:

```typescript
export const secureAuth = createSecureAuth({
  // ...
  ui: {
    passwordStrength: {
      position: "below", // legacy placement under the field
    },
  },
});
```

`uiConfig.passwordStrength.position` flows through `SecureAuthUIProvider` → `useSecureAuthUi()` → package components.

Override on a single page when needed (prop wins over provider):

```tsx
import { ResetPasswordPage } from "@tgoliveira/secure-auth/react";

export default function Page() {
  return <ResetPasswordPage passwordStrengthPosition="below" />;
}
```

Supported values: `"above"` (default) | `"below"`.

The feedback region is mounted from the first render. Before typing, neutral password requirements appear in that region (when policy feedback is enabled). While typing, strength and validation messages update in the same slot without remounting the password input or stealing focus.

## Session policy

By default, users may have multiple concurrent active sessions (different browsers/devices).

Opt in to single active session mode:

```typescript
export const secureAuth = createSecureAuth({
  // ...
  sessions: {
    singleActiveSession: true,
  },
});
```

When enabled, each **fully successful** login keeps the current session and revokes all other active sessions for that user. Applies to email/password (including post-2FA), passkey, and OAuth sign-in. The current device stays signed in; other devices are **signed out automatically** — by default within about **10 seconds** via `SingleActiveSessionMonitor` (server session poll + `signOut` + redirect), or immediately when you focus a revoked tab.

## CAPTCHA (Cloudflare Turnstile)

Optional bot protection for registration and credentials login. Disabled by default.

```typescript
createSecureAuth({
  captcha: {
    enabled: true,
    provider: "turnstile",
    siteKey: process.env.AUTH_CAPTCHA_TURNSTILE_SITE_KEY!,
    secretKey: process.env.AUTH_CAPTCHA_TURNSTILE_SECRET_KEY!,
    pages: {
      register: true,
      login: false,
    },
  },
});
```

`RegisterPage` and `CredentialsLoginForm` render `TurnstileCaptcha` when the matching page flag is enabled. Token field name: `captchaToken`. Server handlers validate before account creation or password verification.

Export: `TurnstileCaptcha` from `@tgoliveira/secure-auth/react/client`.

## Generic password components

For vault passwords, encryption passwords, and other **non-auth** setup flows:

| Export | Entry |
| --- | --- |
| `PasswordStrengthField`, `PasswordSetupFields` | `@tgoliveira/secure-auth/react/client` |
| `validatePasswordSetup`, `validatePasswordAgainstPolicy`, … | `@tgoliveira/secure-auth/client/password-policy` |

See [generic-password-components.md](./generic-password-components.md).

Set `AUTH_SINGLE_ACTIVE_SESSION=true` in the app `.env.local` (see [configuration-reference.md](./configuration-reference.md)).

Default (when omitted): `singleActiveSession: false`.

## Email

All package-sent emails can be customized via optional `email.templates` functions on `createSecureAuth(config)`. When omitted, the package uses built-in defaults.

| Template key | Trigger |
| --- | --- |
| `verificationEmail` | Registration / resend verification |
| `passwordReset` | Forgot-password flow |
| `magicLink` | Magic-link sign-in request |
| `newLoginNotification` | Security alert: sign-in from new device |
| `passwordChangedNotification` | Security alert: password changed |
| `twoFactorDisabledNotification` | Security alert: 2FA disabled |
| `accountEmailChangedNotification` | Security alert: account email changed |
| `magicLinkUsedNotification` | Security alert: magic link sign-in completed |

```typescript
email: {
  from: "Acme <noreply@acme.com>",
  provider: myEmailProvider,      // app implements EmailProvider
  templates: {
    verificationEmail: ({ appName, verifyUrl }) => ({
      subject: `Verify your ${appName} email`,
      html: `...`,
      text: `...`,
    }),
    passwordReset: ({ appName, resetUrl }) => ({ ... }),
    magicLink: ({ appName, magicLinkUrl }) => ({ ... }),
    newLoginNotification: ({ appName, browser, platform, deviceType, ipMasked, occurredAt }) => ({ ... }),
    passwordChangedNotification: ({ appName, occurredAt }) => ({ ... }),
    twoFactorDisabledNotification: ({ appName, occurredAt }) => ({ ... }),
    accountEmailChangedNotification: ({ appName, previousEmail, newEmail, occurredAt }) => ({ ... }),
    magicLinkUsedNotification: ({ appName, browser, platform, deviceType, ipMasked, occurredAt }) => ({ ... }),
  },
}
```

The app owns delivery credentials (`SMTP_*`, etc.). The package owns send call sites and default copy. Security notification templates apply only when `auth.securityNotifications.enabled` is `true`.

## Auth flow paths

```typescript
auth: {
  afterLoginPath: "/dashboard",
  afterLogoutPath: "/login",
  requireEmailVerificationBeforeSignIn: true,
}
```

Path overrides can also live under `ui.paths` (see [architecture.md](./architecture.md)).

## WebAuthn / passkeys

```typescript
webauthn: {
  rpId: "acme.com",
  rpName: "Acme Corp",
  origin: "https://app.acme.com",
}
```

## OAuth

Pass OAuth credentials in `createSecureAuth({ oauth: { google, apple, github, microsoft } })`. Mount NextAuth via `createNextAuthRouteHandlers`. Provider secrets stay in app env.

## Theme CSS

Import package styles and define theme variables in app `globals.css`:

```css
@import "tailwindcss";
@import "@tgoliveira/secure-auth/styles.css";

:root {
  --background: #faf8f5;
  --foreground: #1a1a1a;
  --primary: #4a6741;
  /* ... */
}
```

Optional `ui.cssVariables` apply at runtime via `SecureAuthUIProvider`.

## What not to customize by forking

- Drizzle auth schema (extend via separate tables instead)
- Password hashing parameters (change via documented security review)
- Rate-limit key semantics

See [security.md](./security.md) for security boundaries.

See the [Enpass integration and LiqSense acceptance checklist](enpass.md).

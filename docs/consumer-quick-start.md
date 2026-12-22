# Consumer quick start

**Package:** `@tgoliveira/secure-auth` (install `@latest` from [npm](https://www.npmjs.com/package/@tgoliveira/secure-auth))
**Audience:** Engineers integrating the package into a **brand-new** Next.js App Router application.

This guide is self-contained. You do not need to read package source code.

**Related docs:**

- [minimal-consumer-example.md](./minimal-consumer-example.md) — smallest working integration
- [apps/consumer-demo](../apps/consumer-demo) — canonical in-repo validation app
- [consumer-demo-validation.md](./consumer-demo-validation.md) — validation report
- [package-api.md](./package-api.md) — supported public entry points
- [consumer-validation-checklist.md](./consumer-validation-checklist.md) — verify your integration
- [publishing-private-package.md](./publishing-private-package.md) — registry install

---

## Prerequisites

| Tool | Version |
| --- | --- |
| Node.js | 20.9+ |
| npm | 10+ |
| PostgreSQL | 14+ (16 recommended) |
| Next.js | 16.2.11+ (App Router) |

---

## 1. Install the package

From the public npm registry:

```bash
npm install @tgoliveira/secure-auth@latest
```

Or pin a specific version:

```bash
npm install @tgoliveira/secure-auth@x.y.z
```

---

## 2. Install peer dependencies

The package **requires** these peers in your application. Install them explicitly:

```bash
npm install next@^16.2.11 react@^19 react-dom@^19 next-auth@^4.24.15 drizzle-orm@^0.45.2 postgres
```

Also install dev tooling you will need:

```bash
npm install -D drizzle-kit typescript @types/node @types/react @types/react-dom
```

| Peer | Why |
| --- | --- |
| `next` | App Router route handlers, server components |
| `next-auth` | OAuth session provider (`createNextAuthRouteHandlers`) |
| `react` / `react-dom` | UI primitives from `@tgoliveira/secure-auth/react` |
| `drizzle-orm` | Database client typing with package schema |
| `postgres` | PostgreSQL driver (consumer-owned; not a package peer but required) |

---

## 3. Configure the database

Create `src/lib/db/index.ts`:

```typescript
import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { authSchema, type AuthSchema } from "@tgoliveira/secure-auth/drizzle/schema";

export type DbClient = PostgresJsDatabase<AuthSchema>;

const client = postgres(process.env.DATABASE_URL!, { max: 10 });
export const db = drizzle(client, { schema: authSchema });
```

Set `DATABASE_URL` in `.env.local`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/my_app
```

---

## 4. Import schema

Import `authSchema` and table types from the public export only:

```typescript
import { authSchema, users, type AuthSchema, type User } from "@tgoliveira/secure-auth/drizzle/schema";
```

Do **not** duplicate auth table definitions. The package owns the schema.

If your app has its own tables, merge schemas in the Drizzle client:

```typescript
import { authSchema } from "@tgoliveira/secure-auth/drizzle/schema";
import * as appSchema from "./app-schema";

const schema = { ...authSchema, ...appSchema };
export const db = drizzle(client, { schema });
```

---

## 5. Run migrations

The package ships SQL migrations in `node_modules/@tgoliveira/secure-auth/migrations/`.

Create `drizzle.config.ts`:

```typescript
import { defineConfig } from "drizzle-kit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "node_modules/@tgoliveira/secure-auth"
);

export default defineConfig({
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  schema: path.join(packageRoot, "dist/drizzle/schema.js"),
  out: path.join(packageRoot, "migrations"),
});
```

Add to `package.json`:

```json
{
  "scripts": {
    "db:migrate": "drizzle-kit migrate"
  }
}
```

Apply migrations:

```bash
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/my_app
npm run db:migrate
```

For the shared-passkey contract, confirm `0004_outgoing_william_stryker.sql` has run before deploying
the package. It safely initializes existing credentials with `counter_revision = 0`.

Before enabling portable vault broker grants, also apply `0005_nasty_slipstream.sql`. The feature
remains inert when `webauthn.portableVaultGrants` is absent or disabled.

See [migrations.md](./migrations.md) for monorepo vs downstream details.

---

## 6. Create the `secureAuth` instance

**`createSecureAuth(config)` is the only supported composition root.** Create one instance in `src/lib/secure-auth.ts`.

In-repo apps use `buildSecureAuthConfigFromEnv()` (`apps/dev-harness/src/lib/env/`, `apps/consumer-demo/src/lib/env/`) to map `.env` values into config — see [configuration-reference.md](./configuration-reference.md). You may inline `process.env` reads in your app or use a similar helper; the package must receive typed config only.

```typescript
import "server-only";
import { createSecureAuth } from "@tgoliveira/secure-auth/next";
import type { EmailProvider } from "@tgoliveira/secure-auth/email";
import { db } from "@/lib/db";

const emailProvider: EmailProvider = {
  async send({ to, subject, html, text }) {
    // Your transport — see section 7
  },
};

export const secureAuth = createSecureAuth({
  db,
  app: {
    name: process.env.APP_NAME ?? "My App",
    slug: process.env.APP_SLUG ?? "my-app",
    baseUrl: process.env.APP_BASE_URL ?? "http://localhost:3000",
  },
  auth: {
    afterLoginPath: "/dashboard",
    // Defaults to "/" (app home) when omitted.
    afterLogoutPath: "/",
    requireEmailVerificationBeforeSignIn: false,
    nextAuthSecret: process.env.NEXTAUTH_SECRET!,
    twoFactorEncryptionKey: process.env.TWO_FACTOR_SECRET_ENCRYPTION_KEY!,
  },
  email: {
    from: process.env.EMAIL_FROM ?? "My App <noreply@example.com>",
    provider: emailProvider,
  },
  webauthn: {
    rpId: process.env.WEBAUTHN_RP_ID ?? "localhost",
    rpName: process.env.APP_NAME ?? "My App",
    origin: process.env.WEBAUTHN_ORIGIN ?? "http://localhost:3000",
  },
  server: {
    cookieSecure: process.env.NODE_ENV === "production",
  },
});
```

Import this module from every API route file (directly or transitively) so the runtime is initialized before handlers run.

---

## 7. Configure EmailProvider

The package sends verification and password-reset email **only** through your injected provider:

```typescript
import type { EmailProvider } from "@tgoliveira/secure-auth/email";

export const emailProvider: EmailProvider = {
  async send({ to, subject, html, text }) {
    await mySmtpTransport.send({ to, subject, html, text });
  },
};
```

Wire it in `createSecureAuth({ email: { from, provider: emailProvider } })`.

For local development, log links to the console or use Mailpit SMTP. The consumer demo uses a console `EmailProvider` in `apps/consumer-demo/src/lib/email-provider.ts`. The internal dev harness adds SMTP modules under `apps/dev-harness/src/modules/email/core/` — do not copy those into a consumer app.

---

## 8. Configure OAuth providers

Pass optional OAuth credentials in `createSecureAuth`:

```typescript
oauth: {
  google: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
    : undefined,
  apple: process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET
    ? { clientId: process.env.APPLE_CLIENT_ID, clientSecret: process.env.APPLE_CLIENT_SECRET }
    : undefined,
  github: process.env.AUTH_GITHUB_CLIENT_ID && process.env.AUTH_GITHUB_CLIENT_SECRET
    ? {
        clientId: process.env.AUTH_GITHUB_CLIENT_ID,
        clientSecret: process.env.AUTH_GITHUB_CLIENT_SECRET,
      }
    : undefined,
  microsoft: process.env.AUTH_MICROSOFT_ID && process.env.AUTH_MICROSOFT_SECRET
    ? {
        clientId: process.env.AUTH_MICROSOFT_ID,
        clientSecret: process.env.AUTH_MICROSOFT_SECRET,
        tenantId: process.env.AUTH_MICROSOFT_TENANT_ID ?? "common",
      }
    : undefined,
},
```

Mount NextAuth in your app (app-owned route):

```typescript
// src/app/api/auth/[...nextauth]/route.ts
import "@/lib/secure-auth";
import NextAuth from "next-auth";
import { createNextAuthRouteHandlers } from "@tgoliveira/secure-auth/next";

export const { GET, POST } = createNextAuthRouteHandlers(NextAuth, secureAuth.getServices);
```

Register redirect URIs with each provider:

```text
{APP_BASE_URL}/api/auth/callback/google
{APP_BASE_URL}/api/auth/callback/apple
{APP_BASE_URL}/api/auth/callback/github
{APP_BASE_URL}/api/auth/callback/azure-ad
```

Pass `secureAuth.uiConfig` to `SecureAuthUIProvider` as shown above. It contains only the effective
provider IDs, so `LoginPage` and `RegisterPage` render the final OAuth controls on the first client
frame without exposing credentials or fetching `/api/auth/providers`. Manually constructed legacy
UI config without `oauthProviderIds` intentionally renders no social providers.

---

## 9. Configure passkeys

Passkeys are configured via `webauthn` in `createSecureAuth`:

```typescript
webauthn: {
  rpId: process.env.WEBAUTHN_RP_ID ?? "localhost",
  rpName: "My App",
  origin: process.env.WEBAUTHN_ORIGIN ?? "http://localhost:3000",
  // Recommended in production when all traffic redirects to one canonical host.
  originAliasPolicy: process.env.NODE_ENV === "production" ? "none" : "apex-www",
},
```

| Variable | Rule |
| --- | --- |
| `WEBAUTHN_RP_ID` | Hostname only (`localhost` in dev — not `127.0.0.1`) |
| `WEBAUTHN_ORIGIN` | Full origin including scheme and port. Set to your canonical URL. `originAliasPolicy` defaults to `"apex-www"`; set it to `"none"` in canonical-host production deployments. Use `webauthn.origins` for exact extra hostnames. |

Expose passkey API routes via `secureAuth.routes`:

```typescript
// src/app/api/auth/passkey/login/options/route.ts
import { secureAuth } from "@/lib/secure-auth";
export const POST = secureAuth.routes.passkeyLoginOptions.POST;
```

Use `@tgoliveira/secure-auth/client` helpers in login UI (`passkeyLoginApi`, `prepareAuthenticationOptions`).

Account passkey settings (`PasskeySettings` / `GET /api/account/passkeys`) are capability-aware:
vault-only credentials are protected from deletion and can be explicitly enabled for sign-in through
`secureAuth.routes.passkeyEnableSignIn`. Wire that route at
`/api/account/passkeys/[id]/enable-sign-in`. See
[consumer-passkey-capability-boundaries.md](./consumer-passkey-capability-boundaries.md).

If an independent browser-only feature reuses the same credential, use the package preparation and
verified callbacks and keep all PRF results out of server payloads. See
[passkey-credential-interoperability.md](./passkey-credential-interoperability.md).

For deterministic cross-device vault access, use the opt-in portable broker grant module instead of
assuming WebAuthn PRF output syncs. Wire `passkeyPortableVaultGrantOptions`,
`passkeyPortableVaultGrantVerify`, and `passkeyPortableVaultGrantFinalize`; then use
`requestPortableVaultGrant` and `passkeyPortableVaultGrantApi` from the client entry. Configuration,
receipt-gated enrollment/unlock/revoke, and recovery from interrupted operations are documented in
[portable-vault-grants.md](./portable-vault-grants.md).

For an isolated PWA or a new browser, do not depend on `localStorage` or a copied login hint to add
extension input. Configure the optional server-only
`webauthn.getLoginAuthenticationExtensions({ userId, credentialIds })`, return only bounded
JSON-safe public extension input, and hydrate any encoded `BufferSource` in
`PasskeyLoginHooks.prepareOptions`. Secure-auth does not expose the resolved `userId` separately in
the options response.

When TOTP 2FA is enabled, passkey verify returns `requiresTwoFactor: true` and sets the same httpOnly challenge cookie as credentials login. The client redirects to `ui.paths.loginTwoFactor` (default `/login/2fa?mode=credentials`); the session is finalized only after TOTP verification.

---

## 9b. Configure CAPTCHA (optional)

Cloudflare Turnstile bot protection for registration and/or credentials login. **Disabled by default.**

```env
AUTH_CAPTCHA_ENABLED=false
AUTH_CAPTCHA_TURNSTILE_SITE_KEY=
AUTH_CAPTCHA_TURNSTILE_SECRET_KEY=
AUTH_CAPTCHA_REGISTER_ENABLED=false
AUTH_CAPTCHA_LOGIN_ENABLED=false
```

Map in your app bootstrap (`apps/consumer-demo` uses `buildSecureAuthConfigFromEnv`; see also `apps/dev-harness` for internal-only examples):

```typescript
captcha: {
  enabled: readBooleanEnv("AUTH_CAPTCHA_ENABLED", false),
  provider: "turnstile",
  siteKey: process.env.AUTH_CAPTCHA_TURNSTILE_SITE_KEY,
  secretKey: process.env.AUTH_CAPTCHA_TURNSTILE_SECRET_KEY,
  pages: {
    register: readBooleanEnv("AUTH_CAPTCHA_REGISTER_ENABLED", false),
    login: readBooleanEnv("AUTH_CAPTCHA_LOGIN_ENABLED", false),
  },
},
```

When enabled, package pages render Turnstile automatically. Server handlers validate tokens via Cloudflare Siteverify before account creation or credentials login. OAuth and passkey flows are unaffected.

Obtain keys from the [Cloudflare Turnstile dashboard](https://developers.cloudflare.com/turnstile/). Add your site hostname in Cloudflare before production use.

---

## 10. Configure 2FA

TOTP 2FA requires the encryption key in `createSecureAuth` config (not a separate env read by the package):

```typescript
auth: {
  // ...
  twoFactorEncryptionKey: process.env.TWO_FACTOR_SECRET_ENCRYPTION_KEY!,
},
```

Generate a 32-byte key (example):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Users enable 2FA in your settings UI. Wire account 2FA routes:

```typescript
// src/app/api/account/2fa/setup/start/route.ts
import { secureAuth } from "@/lib/secure-auth";
export const POST = secureAuth.routes.twoFactorSetupStart.POST;
```

Use `@tgoliveira/secure-auth/client` (`twoFactorApi`) in settings components.

### Session policy (optional)

By default users may stay signed in on multiple browsers/devices at once.

To enforce **single active session** (each login revokes other sessions for that user):

```typescript
export const secureAuth = createSecureAuth({
  // ...
  sessions: {
    singleActiveSession: true,
  },
});
```

The current session is preserved; other devices lose access on their next request. Applies after successful email/password, passkey, OAuth, and post-2FA login completion. With 2FA enabled, revocation runs only after TOTP verification — not after the initial passkey or password step.

See [customization.md](./customization.md) and [security.md](./security.md).

---

## 11. Create route handlers

Every auth/account API route is a thin wrapper around `secureAuth.routes.*`:

```typescript
// src/app/api/auth/register/route.ts
import { secureAuth } from "@/lib/secure-auth";
export const POST = secureAuth.routes.register.POST;
```

```typescript
// src/app/api/auth/login/start/route.ts
import { secureAuth } from "@/lib/secure-auth";
export const POST = secureAuth.routes.loginStart.POST;
```

```typescript
// src/app/api/account/route.ts
import { secureAuth } from "@/lib/secure-auth";
export const GET = secureAuth.routes.account.GET;
export const DELETE = secureAuth.routes.account.DELETE;
```

Full route map: [package-api.md](./package-api.md#secureauthroutes-0111-internal).

Health check:

```typescript
// src/app/api/auth/package-health/route.ts
import { secureAuth } from "@/lib/secure-auth";
export const GET = secureAuth.routes.health.GET;
```

---

## 12. Import styles

In `src/app/globals.css`:

```css
@import "tailwindcss";
@import "@tgoliveira/secure-auth/styles.css";
```

Define theme CSS variables (copy from `apps/dev-harness/src/app/globals.css` or define your own):

```css
:root {
  --background: #faf8f5;
  --foreground: #1a1a1a;
  --primary: #4a6741;
  /* ... */
}
```

Import UI from `@tgoliveira/secure-auth/react`.

---

## 13. Wire SecureAuthUIProvider

Page defaults (copy, paths, password policy) come from `secureAuth.uiConfig` — built from your `createSecureAuth({ ui: { ... } })` config.

Password minimum length defaults to **12**. Override in app env (the package does not read env):

```bash
AUTH_PASSWORD_MIN_LENGTH=5
```

Map env into config via `buildSecureAuthConfigFromEnv()` (see `apps/consumer-demo` — canonical reference — or `apps/dev-harness` for internal tooling) or set `passwordPolicy: { minLength: 5 }` directly in `createSecureAuth(config)`. The effective value controls UI hints, browser validation, client checks, and server registration/reset/change-password validation.

### Configure UI in createSecureAuth

```typescript
export const secureAuth = createSecureAuth({
  // ... db, auth, email, webauthn ...
  ui: {
    paths: {
      login: "/login",
      register: "/register",
      account: "/settings/account",
      security: "/settings/security",
    },
    messages: {
      loginTitle: "Sign in to My App",
      registerTitle: "Create your account",
    },
  },
});
```

### Wrap the app layout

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

With NextAuth, wrap both providers (see `apps/consumer-demo/src/components/providers.tsx`).

Package pages call `useSecureAuthUi()` internally. Per-page props still override provider defaults.

See [customization.md](./customization.md).

---

## 14. Ready-to-use pages

Prefer thin route wrappers instead of rebuilding auth screens:

```tsx
// app/(auth)/login/page.tsx
import { LoginPage } from "@tgoliveira/secure-auth/react";

export default function Page() {
  return <LoginPage appSlug="my-app" />;
}
```

Available pages: `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `CheckEmailPage`, `VerifyEmailPage`, `LoginTwoFactorPage`, `LoginCompletePage`, `AccountSettingsPage`, `SecuritySettingsPage`, `SessionsSettingsPage`, `AccountDeletedPage`, optional `DashboardPlaceholderPage`.

**Authenticated-user redirects (default since `0.1.20-internal`):** signed-in users are redirected away from login/register/forgot-password. Configure via `auth.redirectAuthenticatedFromGuestPages` and `auth.authenticatedRedirectPath` in `createSecureAuth`, or opt out per page with `redirectIfAuthenticated={false}`. See [consumer-authenticated-redirect-migration.md](./consumer-authenticated-redirect-migration.md).

Customize via props (`title`, `paths`, `afterLoginPath`, `redirectIfAuthenticated`, `passwordStrengthPosition`, `onSignOut`, …) or via `uiConfig` provider defaults (including `passwordStrength.position`). See [package-api.md](./package-api.md) and [customization.md](./customization.md).

For **non-auth** password setup (vault password, encryption password, etc.), use `PasswordStrengthField` and `PasswordSetupFields` from `@tgoliveira/secure-auth/react/client` with an app-defined `policy` prop. See [generic-password-components.md](./generic-password-components.md).

---

## 15. Optional middleware (guest redirects + incomplete auth)

Client guards on package pages are sufficient for correctness. For defense in depth (fewer flashes), use `createSecureAuthMiddleware` from **`@tgoliveira/secure-auth/next/middleware`** — not the main `/next` entry (Edge-incompatible server bundle).

```typescript
// src/middleware.ts
import {
  createSecureAuthMiddleware,
  buildMiddlewareConfigFromUi,
} from "@tgoliveira/secure-auth/next/middleware";
import { secureAuth } from "@/lib/secure-auth";

export const middleware = createSecureAuthMiddleware({
  ...buildMiddlewareConfigFromUi(secureAuth.uiConfig, process.env.NEXTAUTH_SECRET!),
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
```

Optional: see `apps/dev-harness/src/middleware.ts` for password-manager form rewrites layered on top of package middleware (internal harness only).

---

## 16. Start the application

Required environment variables (minimum) — full list in [configuration-reference.md](./configuration-reference.md):

```env
DATABASE_URL=postgresql://...
NEXTAUTH_SECRET=<long-random-string>
NEXTAUTH_URL=http://localhost:3000
APP_BASE_URL=http://localhost:3000
TWO_FACTOR_SECRET_ENCRYPTION_KEY=<32-byte-base64>
WEBAUTHN_RP_ID=localhost
WEBAUTHN_ORIGIN=http://localhost:3000
EMAIL_FROM=My App <noreply@localhost>
```

```bash
npm run dev
```

Recommended `next.config.ts`:

```typescript
const nextConfig = {
  transpilePackages: ["next-auth"],
  serverExternalPackages: ["postgres", "bcryptjs", "@node-rs/argon2", "@simplewebauthn/server"],
};
export default nextConfig;
```

---

## Common integration mistakes

**1. Wrong middleware import path**
In `middleware.ts`, import from `@tgoliveira/secure-auth/next/middleware` — not
from `@tgoliveira/secure-auth/next`. The `/next` entry bundles server-only code
that is incompatible with the Edge runtime used by Next.js middleware.

**2. `NEXTAUTH_URL` vs `APP_BASE_URL` — both are required and must match**
`NEXTAUTH_URL` is consumed by NextAuth.js internally (callbacks, redirects).
`APP_BASE_URL` is passed into `createSecureAuth` and used for email links and
WebAuthn origin derivation. They must point to the same origin. A mismatch causes
OAuth callbacks to redirect to the wrong URL or WebAuthn challenges to fail origin
validation.

**3. Omitting `SecureAuthUIProvider` causes silent fallback**
If `SecureAuthUIProvider` is not mounted in `app/layout.tsx`, package pages still
render but fall back to hardcoded defaults for `appName`, `paths`, and
`passwordPolicy`. No error is thrown. Always mount the provider with
`config={secureAuth.uiConfig}` at the root layout.

**4. WebAuthn: use `localhost`, not `127.0.0.1`**
`WEBAUTHN_RP_ID` must be `localhost` during local development. Browsers treat
`127.0.0.1` as a different origin and WebAuthn credential creation will fail with
a security error.

**5. Forgetting to import the composition root before `createNextAuthRouteHandlers`**
In the NextAuth route file, `secureAuth` must be imported (even if not used
directly) before calling `createNextAuthRouteHandlers`, because the handler needs
the singleton to be initialized. Pattern:
```typescript
import { secureAuth } from "@/lib/secure-auth"; // ensures init
import { createNextAuthRouteHandlers } from "@tgoliveira/secure-auth/next";
const handler = createNextAuthRouteHandlers(NextAuth, secureAuth.getServices);
```

**6. Missing 2FA and passkey routes**
The minimal example intentionally omits 2FA and passkey routes. If you enable
passkeys or 2FA in config without wiring their routes, the UI will render the
controls but API calls will return 404. Wire all routes from the [route map](./package-api.md#route-map) —
even features you plan to enable later.

---

## 17. Verify installation

1. `GET /api/auth/package-health` returns `{ ok: true, version: "<installed-version>" }`.
2. Register a user at `/register`.
3. Complete email verification (check console/Mailpit).
4. Sign in at `/login`.
5. Enable 2FA and register a passkey under settings.
6. Run [consumer-validation-checklist.md](./consumer-validation-checklist.md).

Reference implementation: [`apps/consumer-demo/`](../apps/consumer-demo) in this monorepo. Use **`apps/dev-harness`** only when developing the package itself — it includes internal tooling not meant for downstream apps.

---

## Production checklist

Before production deployment:

- [ ] Configure real SMTP provider (see [configuration-reference.md](./configuration-reference.md) and `apps/consumer-demo/src/lib/email-provider.ts` for a minimal console provider)
- [ ] Configure OAuth redirect URIs for production domain
- [ ] Rotate all secrets (Auth.js, OAuth, TOTP encryption, SMTP)
- [ ] Verify logging redaction in production log sink
- [ ] Verify rate limits on sensitive endpoints
- [ ] Run full test suite with ≥ 95% coverage
- [ ] Review [security.md](./security.md)

---

## What not to do

| Do not | Do instead |
| --- | --- |
| Import `@tgoliveira/secure-auth/server` | Use `@tgoliveira/secure-auth/next` → `createSecureAuth` |
| Call `createRoutes` or `createAuthServices` | Use `secureAuth.routes.*` |
| Call `getSecureAuthConfig()` or other runtime helpers | Pass config via `createSecureAuth`; use `secureAuth.uiConfig` for UI |
| Deep-import `packages/secure-auth/src/**` | Use [public entry points](./package-api.md) only |
| Read auth secrets from package `process.env` | Map env → `createSecureAuth(config)` in your app |

### Personal API keys (unreleased)

Use services.apiKeyService.personal with apiKeys.enabled explicitly true. The consumer supplies a server constant audience/scope policy and a database transaction from the configured database. issue, list, revoke and lock require a session-derived owner. Never trust a caller-supplied owner. Rotation revokes and issues in one transaction. verify returns a reference only. Call lock in the consuming transaction to serialize against revocation and verify active membership. Keys expire after 90 days. The sp_ namespace is excluded from generic bearer authentication. Existing api_keys storage is reused. A deleted creator leaves a permanently unusable key. No new public route or global state is registered. Consumers must require complete sessions, CSRF protection and rate limiting for management, deliver secrets only to trusted clients, and record audit events without credentials.

# Secure-Auth showcase

Run `python3 -m http.server 4329 --bind 127.0.0.1 --directory apps/showcase/public` from the repository root. Deploy only the public directory to the secure-auth Vercel project. All interactive examples use fictional data in memory. Verify all four login choices, MFA toggle, session revocation and scoped key responses on desktop and mobile. For real extension testing see [Enpass](../../docs/enpass.md).

## Public measurement

Only the canonical HTTPS root is indexed and eligible for optional analytics. The footer lets visitors opt in or withdraw. Global Privacy Control and Do Not Track override the stored preference. The parent loads only local scripts. After opt-in it creates a sandbox on a separate production origin, no referrer and a fixed message. The frame requests one page view with analytics storage denied and a fixed URL. Google receives the browser connection, including IP and browser metadata. Keep enhanced measurement disabled. No demo interactions, input values, URL parameters or fragments are forwarded.

Run `node --test apps/showcase/analytics.test.mjs` from the repository root. In an isolated browser intercept all analytics collection before testing consent, withdrawal, preview exclusion and URL sanitization. Never send test hits to production.

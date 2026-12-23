# dev-harness

**Internal development tool — not a consumer reference.**

This app is the integration harness used to develop and manually test
`@tgoliveira/secure-auth`. It includes features (Swagger UI, API docs page,
extra route groups) that a real consumer would never have.

**If you are integrating the package into your app, use `apps/consumer-demo`
as your reference — not this app.**

| Purpose | App |
|---|---|
| Developing the package | `apps/dev-harness` (this app) |
| Consumer integration reference | `apps/consumer-demo` |
| Smallest working integration | `docs/minimal-consumer-example.md` |

## Firefox and Enpass acceptance check

Use an isolated Firefox profile, a new local Enpass vault and an account created
only for this harness. Use the same origin throughout, including port 3003.

Set `AUTH_TEST_AUTOSUBMIT=true` to test separate documents for email with a
passkey option, password and MFA. Use a single saved item with all three
values. Enable autofill on page load, automatic sign-in and OTP filling.
Start signed out with an unlocked vault. Open `http://localhost:3003/login`
and provide no further input. Expect a password document at `?step=password`,
one credential POST, a separate MFA challenge, one verification POST and an
authenticated dashboard. Record only routes and status codes.

Repeat after restarting Firefox. Separately check that choosing a passkey
cancels automatic advancement, CAPTCHA stays mandatory, a rejected code
does not loop and a backup code works without a TOTP.

### Enpass passkey and OAuth acceptance

Use a loopback-only HTTPS test origin with a dedicated Firefox profile and
a trusted test certificate. Keep the same scheme, hostname and port through
the entire flow. Register a passkey in security settings and save it to the
same Enpass item as the test credentials. Sign out. Test both email autofill and password autofill after Continue.
On each screen, without clicking the password field,
hover or focus the passkey button before six seconds elapse. Wait eight
seconds, then select it and confirm in Enpass. Verify the passkey options
and verification calls succeed without a password POST. With MFA enabled,
expect a single MFA POST and an authenticated dashboard without reloading.

For OAuth, use a separate test database with a matching provider identity.
Simulate only the provider in an isolated test environment. Verify the OAuth
callback redirects to MFA, the first HTML contains the account and OTP
field, and the session is upgraded only after the TOTP is verified. Check
that the browser reaches the dashboard without manual OTP entry. Remove
the simulated provider before reusing the application.

After signing out, verify the public home page remains visible for at least 16 seconds, beyond both autofill windows. There should be no new credential submission.

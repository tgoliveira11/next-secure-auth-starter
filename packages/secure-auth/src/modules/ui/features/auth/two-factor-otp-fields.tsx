import { FormField } from "../../primitives/form-field.js";
import { Input } from "../../primitives/input.js";

export type TwoFactorOtpFieldsProps = {
  /** Helps password managers associate the OTP field with the saved login item. */
  usernameEmail?: string;
};

export function TwoFactorOtpFields({ usernameEmail }: TwoFactorOtpFieldsProps) {
  return (
    <>
      {usernameEmail ? (
        <FormField id="login-2fa-email" label="Email">
          <Input id="login-2fa-email" type="email" name="username" autoComplete="username"
            value={usernameEmail} readOnly />
        </FormField>
      ) : null}

      <FormField id="login-2fa-code" label="Authenticator code">
        <Input
          id="login-2fa-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          pattern="[0-9]{6}"
          autoFocus
        />
      </FormField>

      <details>
        <summary className="cursor-pointer text-sm">Use a backup code</summary>
        <FormField id="login-2fa-backup" label="Backup code">
          <Input id="login-2fa-backup" name="backupCode" autoComplete="off" />
        </FormField>
      </details>
    </>
  );
}

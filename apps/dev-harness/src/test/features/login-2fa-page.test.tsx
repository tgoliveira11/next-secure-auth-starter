/** @vitest-environment happy-dom */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CredentialsTwoFactorForm } from "@/components/auth/credentials-two-factor-form";

describe("credentials two-factor form", () => {
  it("uses a native POST to /login/2fa for password managers", () => {
    render(<CredentialsTwoFactorForm usernameEmail="user@example.com" />);
    const form = screen.getByRole("button", { name: "Continue" }).closest("form") as HTMLFormElement;
    expect(form.getAttribute("action")).toBe("/login/2fa");
    expect(form.getAttribute("method")).toBe("post");
    expect(form.querySelector('input[name="code"]')).toBeTruthy();
    expect(form.querySelector('input[name="mode"][value="credentials"]')).toBeTruthy();
    expect(form.querySelector('input[name="username"][autocomplete="username"]')).toBeTruthy();
    expect(form.querySelector('input[name="code"]')?.getAttribute("autocomplete")).toBe("one-time-code");
    expect(form.querySelector('input[name="code"]')?.getAttribute("maxlength")).toBe("6");
  });

  it("shows query-string errors for failed native submissions", () => {
    render(<CredentialsTwoFactorForm errorCode="invalid_code" />);
    expect(screen.getByRole("alert").textContent).toContain("Invalid authenticator or backup code");
  });
});

describe("TOTP autofill", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup(errorCode?: string) {
    vi.useFakeTimers();
    render(<CredentialsTwoFactorForm errorCode={errorCode} />);
    const code = screen.getByLabelText("Authenticator code") as HTMLInputElement;
    const form = code.form!;
    const submit = vi.spyOn(form, "requestSubmit").mockImplementation(() => {});
    return { code, form, submit };
  }

  it("submits a complete fill once, including a leading zero", () => {
    const { code, submit } = setup();
    fireEvent.input(code, { target: { value: "012345" } });
    fireEvent.change(code);
    vi.advanceTimersByTime(300);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it.each(["12345", "12345a", ""])("ignores incomplete or invalid codes (%s)", value => {
    const { code, submit } = setup();
    fireEvent.input(code, { target: { value } });
    vi.advanceTimersByTime(300);
    expect(submit).not.toHaveBeenCalled();
  });

  it("defers to the extension when it submits first", () => {
    const { code, form, submit } = setup();
    fireEvent.input(code, { target: { value: "012345" } });
    fireEvent.submit(form);
    vi.advanceTimersByTime(300);
    expect(submit).not.toHaveBeenCalled();
  });

  it("does not retry an invalid challenge automatically", () => {
    const { code, submit } = setup("invalid_code");
    fireEvent.input(code, { target: { value: "012345" } });
    vi.advanceTimersByTime(300);
    expect(submit).not.toHaveBeenCalled();
  });

  it("keeps backup entry manual and valid without TOTP", () => {
    const { code, form, submit } = setup();
    form.querySelector("details")!.open = true;
    fireEvent.input(code, { target: { value: "012345" } });
    vi.advanceTimersByTime(300);
    expect(submit).not.toHaveBeenCalled();
    code.value = "";
    fireEvent.input(screen.getByLabelText("Backup code"), { target: { value: "AAAA-BBBB-CCCC" } });
    expect(form.checkValidity()).toBe(true);
  });
});

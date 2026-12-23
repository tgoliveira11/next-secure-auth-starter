/** @vitest-environment happy-dom */
import { fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TwoFactorLoginForm } from "../two-factor-login-form.js";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it.each(["credentials", "oauth"] as const)("accepts one %s submit while navigation is pending", mode => {
  vi.useFakeTimers();
  const view = render(<TwoFactorLoginForm mode={mode} />);
  const form = view.container.querySelector("form")!;
  const code = form.querySelector('input[name="code"]')!;
  const request = vi.spyOn(form, "requestSubmit").mockImplementation(() => {});
  fireEvent.input(code, { target: { value: "012345" } });
  expect(fireEvent.submit(form)).toBe(true);
  fireEvent.input(code, { target: { value: "012345" } });
  vi.advanceTimersByTime(500);
  expect(request).not.toHaveBeenCalled();
  expect(fireEvent.submit(form)).toBe(false);
  view.rerender(<TwoFactorLoginForm mode={mode} errorCode="invalid_code" />);
  expect(fireEvent.submit(form)).toBe(true);
  view.unmount();
});

it.each(["credentials", "oauth"] as const)("detects silent %s autofill once", mode => {
  vi.useFakeTimers();
  const view = render(<TwoFactorLoginForm mode={mode} usernameEmail="test@example.invalid" />);
  const form = view.container.querySelector("form")!;
  const code = form.querySelector<HTMLInputElement>('input[name="code"]')!;
  const request = vi.spyOn(form, "requestSubmit").mockImplementation(() => { fireEvent.submit(form); });
  code.value = "012345";
  vi.advanceTimersByTime(12000);
  expect(request).toHaveBeenCalledTimes(1);
  view.unmount();
});

it("does not retry on errors or poll indefinitely in a hidden tab", () => {
  vi.useFakeTimers();
  const view = render(<TwoFactorLoginForm mode="oauth" usernameEmail="test@example.invalid" />);
  const form = view.container.querySelector("form")!;
  const code = form.querySelector<HTMLInputElement>('input[name="code"]')!;
  const request = vi.spyOn(form, "requestSubmit").mockImplementation(() => {});
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  code.value = "012345";
  vi.advanceTimersByTime(11000);
  hidden.mockReturnValue(false);
  vi.advanceTimersByTime(500);
  view.rerender(<TwoFactorLoginForm mode="oauth" errorCode="invalid_code" usernameEmail="test@example.invalid" />);
  fireEvent.input(code);
  vi.advanceTimersByTime(500);
  expect(request).not.toHaveBeenCalled();
  view.unmount();
});

it("excludes a partial OTP when switching to backup and restores OTP mode", () => {
  const view = render(<TwoFactorLoginForm mode="credentials" />);
  const details = view.container.querySelector("details")!;
  const code = view.container.querySelector<HTMLInputElement>('input[name="code"]')!;
  const backup = view.container.querySelector<HTMLInputElement>('input[name="backupCode"]')!;
  code.value = "123";
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(code.disabled).toBe(true);
  expect(backup.disabled).toBe(false);
  details.open = false;
  fireEvent(details, new Event("toggle"));
  expect(code.disabled).toBe(false);
  expect(backup.disabled).toBe(true);
  view.unmount();
});

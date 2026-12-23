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

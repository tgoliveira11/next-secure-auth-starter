/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { useSavedLogin } from "../use-saved-login.js";

function setup(path = "/login") {
  vi.useFakeTimers();
  window.history.replaceState({}, "", path);
  function TestForm() {
    const saved = useSavedLogin(true, "email");
    return (
      <form ref={saved} id="login-credentials-form" action="/login" method="post">
        <input name="email" type="email" autoComplete="username" required />
        <input name="password" type="password" autoComplete="current-password" required />
        <input id="otp" autoComplete="one-time-code" />
      </form>
    );
  }
  const { container } = render(<TestForm />);
  const form = container.querySelector("form")!;
  const submit = vi.spyOn(form, "requestSubmit").mockImplementation(() => {});
  const [email, password] = Array.from(container.querySelectorAll("input"));
  function fill() {
    email!.value = "qa@example.invalid";
    password!.value = "fixture-only";
  }
  return { form, fill, submit };
}

describe("saved login test harness", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/");
  });

  it("submits one complete initial fill", () => {
    const { fill, submit } = setup();
    fill();
    vi.advanceTimersByTime(6100);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("delays extension submits from the fill and advances only once", () => {
    const { form, fill, submit } = setup();
    vi.advanceTimersByTime(12000);
    fill();
    expect(fireEvent.submit(form)).toBe(false);
    vi.advanceTimersByTime(5900);
    expect(fireEvent.submit(form)).toBe(false);
    expect(submit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(7000);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("does not retry an error page", () => {
    const { fill, submit } = setup("/login?error=invalid_credentials");
    fill();
    vi.advanceTimersByTime(7000);
    expect(submit).not.toHaveBeenCalled();
  });

  it("leaves a late fill for the user", () => {
    const { fill, submit } = setup();
    vi.advanceTimersByTime(9500);
    fill();
    vi.advanceTimersByTime(7000);
    expect(submit).not.toHaveBeenCalled();
  });
});

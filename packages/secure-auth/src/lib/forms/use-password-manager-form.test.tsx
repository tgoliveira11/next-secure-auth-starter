import { render, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePasswordManagerFormSubmit } from "./use-password-manager-form";

describe("usePasswordManagerFormSubmit", () => {
  it("redirects programmatic form submission through the React submit handler", () => {
    const handler = vi.fn();
    function Form() {
      const ref = usePasswordManagerFormSubmit();
      return <form ref={ref} aria-label="Sign in" onSubmit={(event) => {
        event.preventDefault();
        handler();
      }} />;
    }

    const view = render(<Form />);
    const form = view.getByRole("form", { name: "Sign in" }) as HTMLFormElement;
    form.submit();
    expect(handler).toHaveBeenCalledOnce();
    view.unmount();
  });

  it("keeps the form's native submit method when requestSubmit is absent", () => {
    const form = document.createElement("form");
    const nativeSubmit = form.submit;
    Object.defineProperty(form, "requestSubmit", { value: undefined });
    renderHook(() => {
      const ref = usePasswordManagerFormSubmit();
      ref.current = form;
    });
    expect(form.submit).toBe(nativeSubmit);
  });

  it("allows a form ref to be absent", () => {
    const { result } = renderHook(() => usePasswordManagerFormSubmit());
    expect(result.current.current).toBeNull();
  });

  it.each([true, false])("cleans up an attached submit method (same form: %s)", (sameForm) => {
    const form = document.createElement("form");
    const nativeSubmit = vi.fn();
    form.submit = nativeSubmit;
    const { result, unmount } = renderHook(() => {
      const ref = usePasswordManagerFormSubmit();
      ref.current = form;
      return ref;
    });
    const patchedSubmit = form.submit;
    expect(patchedSubmit).not.toBe(nativeSubmit);

    if (!sameForm) result.current.current = document.createElement("form");
    unmount();
    if (sameForm) {
      form.submit();
      expect(nativeSubmit).toHaveBeenCalledOnce();
    } else {
      expect(form.submit).toBe(patchedSubmit);
    }
  });
});

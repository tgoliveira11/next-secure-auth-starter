import { useEffect, useRef } from "react";

/** Observe a short initial autofill window. Any manual interaction takes priority. */
export function useSavedLogin(enabled: boolean, field: "email" | "password") {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = ref.current;
    if (!enabled || !form || new URLSearchParams(location.search).has("error")) return;
    if (new URL(form.action).origin !== location.origin) return;
    const controller = new AbortController();
    const interval = setInterval(() => {
      const input = form.elements.namedItem(field);
      if (!(input instanceof HTMLInputElement) || !input.value || !input.validity.valid) return;
      if (field === "password" && !new FormData(form).get("email")) return;
      if (document.hidden) return;
      stop();
      form.requestSubmit();
    }, field === "email" ? 6000 : 450);
    const timeout = setTimeout(stop, 9000);
    function stop(event?: Event) {
      if (event?.type === "keydown" && !event.isTrusted) return;
      clearInterval(interval);
      clearTimeout(timeout);
      controller.abort();
    }
    for (const event of ["pointerdown", "keydown", "paste", "submit", "pagehide"]) {
      window.addEventListener(event, stop, { capture: true, signal: controller.signal });
    }
    return stop;
  }, [enabled, field]);
  return ref;
}

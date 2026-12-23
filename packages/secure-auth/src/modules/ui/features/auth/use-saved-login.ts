import { useEffect, useRef } from "react";

/** Give each saved email a full passkey choice window, including delayed extension submits. */
export function useSavedLogin(enabled: boolean, field: "email" | "password", manual = false) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = ref.current;
    if (!enabled || !form || new URLSearchParams(location.search).has("error")) return;
    if (new URL(form.action).origin !== location.origin) return;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    let observed = "";
    let since = 0;
    let explicit = false;
    let interval: ReturnType<typeof setInterval> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    function pause() {
      clearInterval(interval);
      clearTimeout(timeout);
      observed = "";
    }
    function stop() {
      pause();
      controller.abort();
    }
    function check() {
      if (!form) return;
      const input = form.elements.namedItem(field);
      if (!(input instanceof HTMLInputElement) || !input.value || !input.validity.valid || document.hidden) {
        observed = "";
        return;
      }
      if (field === "email") {
        if (observed !== input.value) {
          observed = input.value;
          since = Date.now();
          clearTimeout(timeout);
          return;
        }
        if (Date.now() - since < 6000) return;
      } else if (!new FormData(form).get("email")) return;
      stop();
      form.requestSubmit();
    }
    function watch() {
      pause();
      interval = setInterval(check, field === "email" ? 100 : 450);
      timeout = setTimeout(pause, 9000);
    }
    if (!manual) watch();
    if (field === "email" || manual) {
      // requestSubmit() can produce a trusted submit. Check the activating click instead.
      form.addEventListener("click", event => {
        const button = event.target instanceof Element && event.target.closest("button");
        if (!event.isTrusted || !button || button.type !== "submit") return;
        explicit = true;
        setTimeout(() => { explicit = false; }, 0);
      }, options);
      form.addEventListener("submit", event => {
        if (explicit) {
          stop();
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (manual) return;
        if (!observed) watch();
        check();
      }, options);
    } else {
      form.addEventListener("submit", stop, options);
    }
    function interact(event: Event) {
      if (event.isTrusted) pause();
    }
    for (const event of ["pointerdown", "keydown", "paste"]) {
      window.addEventListener(event, interact, options);
    }
    window.addEventListener("pagehide", stop, options);
    return stop;
  }, [enabled, field, manual]);
  return ref;
}

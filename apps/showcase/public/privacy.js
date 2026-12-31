(() => {
  const home = 'https://secure-auth.tgoliveira11.tech/';
  if (window !== top || location.origin + location.pathname !== home) return;
  const panel = document.querySelector('.privacy');
  const key = 'showcase.analytics.v1';
  const blocked = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  let counted = false;
  let frame;
  panel.hidden = false;

  function apply(choice) {
    const enabled = !blocked && choice === 'yes';
    panel.querySelector('#allow').disabled = blocked || enabled;
    panel.querySelector('[role=status]').textContent = blocked ? 'Off by browser preference.' :
      enabled ? 'Analytics on.' : 'Analytics off.';
    if (!enabled) {
      frame?.remove();
      return;
    }
    if (counted || location.origin + location.pathname !== home) return;
    counted = true;
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.sandbox = 'allow-scripts allow-same-origin';
    frame.referrerPolicy = 'no-referrer';
    frame.src = 'https://secure-auth-eight-gold.vercel.app/metrics.html';
    frame.onload = () => frame.contentWindow?.postMessage('public-view', 'https://secure-auth-eight-gold.vercel.app');
    document.body.append(frame);
  }

  function choose(choice) {
    try { localStorage.setItem(key, choice); } catch { /* This visit only. */ }
    apply(choice);
  }
  panel.querySelector('#allow').onclick = () => choose('yes');
  panel.querySelector('#deny').onclick = () => choose('no');
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  let choice;
  try { choice = localStorage.getItem(key); } catch { /* Default off. */ }
  apply(choice);
})();

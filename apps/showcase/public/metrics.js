(() => {
  const origin = 'https://secure-auth.tgoliveira11.tech';
  if (parent === window || location.href !== 'https://secure-auth-eight-gold.vercel.app/metrics.html') return;
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== origin || event.data !== 'public-view') return;
    const id = 'G-SL5XWT6Y12';
    window.dataLayer = [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      analytics_storage: 'denied'
    });
    gtag('set', 'send_page_view', false);
    gtag('js', new Date());
    gtag('set', { page_location: origin + '/', page_referrer: '', page_title: 'Secure Auth' });
    gtag('config', id, {
      send_page_view: false,
      page_location: origin + '/', page_referrer: '', page_title: 'Secure Auth',
      allow_google_signals: false, allow_ad_personalization_signals: false,
      ignore_referrer: true
    });
    gtag('event', 'page_view', { send_to: id, page_location: origin + '/', page_referrer: '', page_title: 'Secure Auth' });
    const tag = document.createElement('script');
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }, { once: true });
})();

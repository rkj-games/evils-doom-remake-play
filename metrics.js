// Shared by both editions on rkj-games.github.io. No Google code before opt-in.
(() => {
  const id = 'G-2B021Q0ZY4';
  const key = 'evils-doom.analytics';
  const box = document.getElementById('analytics');
  const edition = box.dataset.edition;
  let loaded = false;

  function tag() { window.dataLayer.push(arguments); }

  function apply(allowed) {
    box.checked = allowed;
    window['ga-disable-' + id] = !allowed;
    if (!allowed) {
      for (const name of document.cookie.split(';').map(pair => pair.trim().split('=')[0])) {
        if (/^evilsdoom_ga(?:_|$)/.test(name)) {
          document.cookie = name + '=; Max-Age=0; Path=/';
        }
      }
      return;
    }
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    tag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    tag('js', new Date());
    tag('config', id, {
      cookie_prefix: 'evilsdoom', cookie_domain: 'none',
      allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: location.origin + location.pathname,
      page_referrer: document.referrer ? new URL(document.referrer).origin : '',
      send_page_view: false
    });
    tag('event', 'page_view', {edition});
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }

  box.addEventListener('change', () => {
    try { localStorage.setItem(key, String(box.checked)); } catch {}
    apply(box.checked);
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue === 'true');
  });
  window.addEventListener('game-started', () => {
    if (box.checked && loaded) tag('event', 'game_start', {edition});
  }, {once: true});
  let saved = false;
  try { saved = localStorage.getItem(key) === 'true'; } catch {}
  apply(saved);
})();

// Shared by both editions on rkj-games.github.io. No Google code before opt-in.
(() => {
  const id = 'G-2B021Q0ZY4';
  const settings = document.getElementById('analytics');
  const edition = settings.dataset.edition;
  const dialog = document.getElementById('cookies');
  let enabled = false;
  let loaded = false;

  function tag() { window.dataLayer.push(arguments); }

  function apply(allowed) {
    enabled = allowed;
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

  const syncChoice = () => apply(dialog.dataset.allowed === 'true');
  dialog.addEventListener('preferencechange', syncChoice);
  window.addEventListener('game-started', () => {
    if (enabled && loaded) tag('event', 'game_start', {edition});
  }, {once: true});
  syncChoice();
})();

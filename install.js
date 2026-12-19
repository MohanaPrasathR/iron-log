/* Installing LastSet from the web, without an app store.
   - Android and computers (Chrome, Edge, Samsung Internet): the browser offers a one-tap install; we keep that offer
     (beforeinstallprompt) and show it on our own Install button.
   - iPhone and iPad: Apple only allows "Add to Home Screen" from the share menu, so we show those steps.
   - Inside another app's browser (Instagram, Facebook...) nothing can be installed, so we say to open a real browser.
   Loaded early (before app.js) because the browser may make its offer while the page is still loading.
   Used by the app (sign-in screen, Today, Settings) and by the download page (get.html). */
(function () {
  'use strict';
  var offer = null, installed = false, subs = [];
  var ua = navigator.userAgent || '';
  var ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  var android = /android/i.test(ua);
  var inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Twitter|Snapchat|Pinterest|; wv\)/i.test(ua);
  var platform = ios ? 'ios' : android ? 'android' : 'desktop';

  function isApp() {
    try { if (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches)) return true; } catch (e) { /* ignore */ }
    return navigator.standalone === true || /^android-app:/.test(document.referrer || '');
  }
  function state() {
    if (isApp()) return 'app';         // already running as the installed app
    if (installed) return 'installed'; // installed on this device, but this is a browser tab
    if (offer) return 'offer';         // the browser can install it in one tap
    if (inApp) return 'inapp';
    return platform;                   // 'ios' | 'android' | 'desktop': show the steps
  }
  function tell() { var s = state(); subs.forEach(function (f) { try { f(s); } catch (e) { /* ignore */ } }); }

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); offer = e; tell(); });
  window.addEventListener('appinstalled', function () { offer = null; installed = true; tell(); });
  // Android Chrome can tell a site that its own web app is installed (manifest: related_applications)
  if (navigator.getInstalledRelatedApps && !isApp()) {
    navigator.getInstalledRelatedApps().then(function (l) { if (l && l.length) { installed = true; tell(); } }).catch(function () { /* ignore */ });
  }

  var svg = function (p) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var ICON = {
    share: svg('<path d="M12 15V3.5M8 7.5l4-4 4 4"/><path d="M7 11H6a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 18 11h-1"/>'),
    plus: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>'),
    menu: svg('<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3"/>'),
    down: svg('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>'),
    done: svg('<path d="M5 12.5 9.5 17 19 7.5"/>'),
    open: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    screen: svg('<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20.5h8M12 16.5v4"/>')
  };
  var STEPS = {
    ios: [
      [ICON.share, /crios|edgios|fxios/i.test(ua) ? 'Tap <b>Share</b> in the address bar.' : 'Tap <b>Share</b> at the bottom of Safari (top right on iPad).'],
      [ICON.plus, 'Scroll down and tap <b>Add to Home Screen</b>.'],
      [ICON.done, 'Tap <b>Add</b>. LastSet opens from your home screen like any other app.']
    ],
    android: [
      [ICON.menu, 'Open the browser menu (<b>⋮</b>, top right).'],
      [ICON.down, 'Tap <b>Install app</b> or <b>Add to Home screen</b>.'],
      [ICON.done, 'Tap <b>Install</b>. LastSet appears with your other apps.']
    ],
    inapp: [
      [ICON.menu, 'You are inside another app’s browser. Open its menu (<b>⋮</b> or the compass).'],
      [ICON.open, 'Choose <b>Open in browser</b>, <b>Chrome</b> or <b>Safari</b>.'],
      [ICON.down, 'Install LastSet from there.']
    ],
    desktop: [
      [ICON.screen, 'Open this page in <b>Chrome</b> or <b>Edge</b>.'],
      [ICON.down, 'Click the <b>install icon</b> at the right of the address bar.'],
      [ICON.done, 'LastSet opens in its own window, from the Start menu or the Dock.']
    ]
  };

  function copyLink(text) {
    var ok = function () { return 'copied'; };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(ok, function () { return 'failed'; });
    return Promise.resolve('failed');
  }

  window.LastSetInstall = {
    platform: platform,
    state: state,
    steps: function (which) { return STEPS[which] || STEPS[platform]; },
    onChange: function (f) { subs.push(f); },
    // one-tap install; resolves true when the person accepted. An offer works once, so it is used up either way.
    install: function () {
      if (!offer) return Promise.resolve(false);
      var p = offer; offer = null;
      return Promise.resolve(p.prompt()).then(function () { return p.userChoice; }).then(function (c) {
        var yes = !!(c && c.outcome === 'accepted');
        if (yes) installed = true;
        tell();
        return yes;
      }).catch(function () { tell(); return false; });
    },
    // the link friends should open: the download page next to the app
    link: function () { return new URL('get', location.href).href; },
    // the phone's own share sheet, or copies the message when there is none. Resolves 'shared' | 'copied' | 'closed' | 'failed'
    share: function () {
      var url = this.link(), text = 'Try LastSet, a free gym tracker. It remembers every set and shows what to lift next.';
      if (navigator.share) return navigator.share({ title: 'LastSet', text: text, url: url }).then(function () { return 'shared'; }, function (e) { return e && e.name === 'AbortError' ? 'closed' : copyLink(text + ' ' + url); });
      return copyLink(text + ' ' + url);
    }
  };
})();

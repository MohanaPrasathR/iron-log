/* Light or dark, before anything paints. Loaded in <head> (its own file, so the Content-Security-Policy
   can keep forbidding inline scripts). Light (white) is the default; "dark" stays navy; "system" follows
   the phone's setting and changes with it. app.js calls LastSetTheme.set() with the choice saved in your account,
   and this file keeps a copy on the device so the next launch opens in the right colours. */
(function () {
  var KEY = 'lastset:theme', BG = { dark: '#12131c', light: '#f3f4f8' };
  var pref = 'light';
  try { pref = localStorage.getItem(KEY) || 'light'; } catch (e) { /* private mode */ }
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function mode() { return pref === 'system' ? (mq && mq.matches ? 'light' : 'dark') : pref === 'dark' ? 'dark' : 'light'; }
  function apply() {
    var m = mode();
    document.documentElement.setAttribute('data-theme', m);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', BG[m]);
    return m;
  }
  apply();
  function follow() { if (pref === 'system') apply(); }
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', follow); else if (mq.addListener) mq.addListener(follow); }
  window.LastSetTheme = {
    set: function (p) {
      pref = p === 'dark' || p === 'system' ? p : 'light';
      try { localStorage.setItem(KEY, pref); } catch (e) { /* ignore */ }
      return apply();
    },
    pref: function () { return pref; },
    mode: mode,
  };
})();

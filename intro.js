/* Launch animation: an athlete presses the bar overhead, it locks out where the logo belongs and becomes it, and the app
   opens from the logo. launch3d.js draws it in 3D; this file only decides whether it plays, and keeps the app covered
   until it starts. Once per launch (a reload does not replay it); a tap or any key skips it. It does not play with
   "reduce motion" on, when switched off in Settings, on phones with very little memory, with Data Saver on before the
   app is saved on the phone, or when it cannot start within 2.5 seconds (a first visit on a slow phone): then the
   cover simply fades. "Watch it" in Settings plays it once more, whatever those settings say. What happened is left on
   <html data-intro="...">, for tests and for finding out why it did not play. Its own file, not inline in index.html,
   so the Content-Security-Policy in _headers can forbid inline scripts. */
(function () {
  var el = document.getElementById('intro');
  if (!el) return;
  var root = document.documentElement, flag = null, off = false;
  try { flag = sessionStorage.getItem('lastset:intro'); sessionStorage.setItem('lastset:intro', '1'); } catch (e) { /* storage blocked */ }
  try { off = localStorage.getItem('lastset:launch') === 'off'; } catch (e) { /* storage blocked */ }
  var again = flag === 'again'; // "Watch it" in Settings: asked for, so it plays even when it would not by itself
  var why = flag === '1' ? 'seen' : document.hidden ? 'hidden' : again ? ''
    : off ? 'off'
    : window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'calm'
    : navigator.deviceMemory && navigator.deviceMemory < 2 ? 'weak'
    : navigator.connection && navigator.connection.saveData && !(navigator.serviceWorker && navigator.serviceWorker.controller) ? 'saver' : '';
  if (why) { root.setAttribute('data-intro', why); el.remove(); return; }
  if (again) el.classList.add('again');

  // the big words behind the athlete: a column as wide as a phone, also on wide screens
  var W = window.innerWidth, H = window.innerHeight, c = Math.min(W, H * 0.4621);
  el.style.setProperty('--is', (c * 0.4308).toFixed(1) + 'px');
  el.style.setProperty('--ix', ((W - c) / 2 + c * 0.046).toFixed(1) + 'px');
  el.style.setProperty('--iy', (H * 0.2915).toFixed(1) + 'px');

  // shared with launch3d.js: state 'wait' (loading), 'play', 'gone'; stop() halts its drawing, free() gives the memory back,
  // stats says how fast it drew
  var ctl = window.LastSetIntro = { el: el, state: 'wait', until: performance.now() + 2500, stats: [] };
  root.setAttribute('data-intro', 'wait');
  function quit(e) {
    if (e && e.type === 'pointerdown') { // the click this tap makes next must not press the button under the fading cover
      var eat = function (ev) { ev.preventDefault(); ev.stopPropagation(); window.removeEventListener('click', eat, true); };
      window.addEventListener('click', eat, true);
      setTimeout(function () { window.removeEventListener('click', eat, true); }, 700);
    }
    ctl.end('skipped');
  }
  function hidden() { if (document.hidden) ctl.end('hidden'); }
  function close(fade, how) {
    if (ctl.state === 'gone') return;
    ctl.state = 'gone';
    root.setAttribute('data-intro', [how].concat(ctl.stats).join(' '));
    try { if (ctl.stop) ctl.stop(); } catch (e) { /* ignore */ }
    window.removeEventListener('keydown', quit, true);
    window.removeEventListener('wheel', quit);
    document.removeEventListener('visibilitychange', hidden);
    function gone() {
      el.remove();
      try { if (ctl.free) ctl.free(); } catch (e) { /* ignore */ }
      if (window.LastSetIntro === ctl) window.LastSetIntro = undefined; // nothing keeps the 3D scene in memory now
    }
    if (fade) { el.classList.add('out'); setTimeout(gone, 320); } else gone();
  }
  ctl.end = function (how) { close(true, how || 'cut'); }; // cut short, or never started: fade away
  ctl.done = function () { close(false, 'done'); }; // played to the end: the app is already showing
  el.addEventListener('pointerdown', quit);
  window.addEventListener('keydown', quit, true);
  window.addEventListener('wheel', quit, { passive: true });
  document.addEventListener('visibilitychange', hidden);
  setTimeout(function () { if (ctl.state === 'wait') ctl.end('late'); }, 2500);
  setTimeout(function () { ctl.end('cap'); }, 7000); // whatever happens, the app is never covered for longer (it ends by 5.5 s)
  import('./launch3d.js').then(function (m) { return m.play(ctl); }).catch(function (err) {
    console.warn('LastSet launch animation off:', err && err.message);
    ctl.end('failed');
  });
})();

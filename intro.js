/* Launch intro. Lives in its own file (not inline in index.html) so the
   Content-Security-Policy in _headers can forbid inline scripts. */
(function () {
  // plays once per app launch; tap to skip; shorter fade-only version for reduced motion
  var el = document.getElementById('intro');
  if (!el) return;
  var seen = false;
  try { seen = sessionStorage.getItem('lastset:intro') === '1'; sessionStorage.setItem('lastset:intro', '1'); } catch (e) { /* ignore */ }
  if (seen) { el.remove(); return; }
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) el.classList.add('calm');
  var done = false;
  function end() { if (done) return; done = true; el.classList.add('out'); setTimeout(function () { el.remove(); }, 450); }
  el.addEventListener('click', end);
  setTimeout(function () { if (!done) { done = true; el.remove(); } }, calm ? 1000 : 2050);
})();

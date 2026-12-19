/* The download page (get.html): one install button that does the right thing on each device,
   and the install steps for Android, iPhone and computers. install.js knows what this browser can do. */
(function () {
  'use strict';
  var L = window.LastSetInstall;
  var $ = function (s) { return document.querySelector(s); };
  var go = $('#go'), note = $('#go-note'), steps = $('#steps');
  var tabs = [].slice.call(document.querySelectorAll('#os button'));
  var view = L.platform; // the visitor's own device first
  document.body.classList.toggle('on-phone', L.platform !== 'desktop'); // no QR code when you are already on the phone
  // the code opens the same address as this page (an internet provider may block one of them and not the other)
  var qr = $('.g-qr img'), host = { 'lastset-app.netlify.app': 'icons/qr-get-netlify.svg', 'lastset-rho.vercel.app': 'icons/qr-get-vercel.svg' }[location.hostname];
  if (host) qr.src = host;

  function paintSteps(os) {
    view = os;
    tabs.forEach(function (b) { var on = b.dataset.os === os; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    // on the visitor's own phone, inside another app's browser, the first step is to leave it
    var key = os === L.platform && L.state() === 'inapp' ? 'inapp' : os;
    steps.innerHTML = L.steps(key).map(function (x) { return '<li><span class="ic">' + x[0] + '</span><span>' + x[1] + '</span></li>'; }).join('');
  }
  function showHow() {
    var how = $('#how');
    how.scrollIntoView({ behavior: 'smooth', block: 'start' });
    how.classList.remove('flash'); void how.offsetWidth; how.classList.add('flash');
  }
  function install() {
    go.disabled = true;
    L.install().then(function (yes) {
      go.disabled = false;
      if (!yes) note.textContent = 'Not installed. Press the button to try again, or use the steps below.';
    });
  }
  function paint() {
    var s = L.state(), where = L.platform === 'desktop' ? 'your Start menu or Dock' : 'your home screen';
    var ui = {
      app: ['Open LastSet', 'You are already using the installed app.', function () { location.href = './'; }],
      installed: ['Installed ✓', 'Open LastSet from ' + where + '.', null],
      offer: [L.platform === 'desktop' ? 'Install on this computer' : 'Install LastSet', L.platform === 'desktop' ? 'Or scan the code below to put it on your phone.' : 'Takes about 10 seconds.', install],
      ios: ['Add to iPhone', 'Two taps in Safari. The steps are below.', showHow],
      android: ['Install on Android', 'Two taps in your browser menu. The steps are below.', showHow],
      inapp: ['How to install', 'Open this page in your browser first. The steps are below.', showHow],
      desktop: ['Get it on your phone', 'Scan the code below with your phone camera.', showHow]
    }[s];
    go.textContent = ui[0]; go.onclick = ui[2]; go.disabled = !ui[2];
    note.textContent = ui[1];
    paintSteps(view);
  }
  tabs.forEach(function (b) { b.onclick = function () { paintSteps(b.dataset.os); }; });
  $('#share').onclick = function () {
    var b = this;
    L.share().then(function (r) {
      if (r !== 'copied' && r !== 'failed') return;
      var t = b.textContent;
      b.textContent = r === 'copied' ? 'Link copied. Paste it to your friend.' : L.link();
      setTimeout(function () { b.textContent = t; }, 4000);
    });
  };
  L.onChange(paint);
  paint();
})();

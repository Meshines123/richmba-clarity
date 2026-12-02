/* Rich MBA sign-up admin: search, copy numbers, menu drawer, colour + theme settings. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var $ = function (id) { return d.getElementById(id); };
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  /* event picker submits by itself */
  var ev = $('ev');
  if (ev) ev.addEventListener('change', function () { ev.form.submit(); });

  /* search */
  var q = $('q'), rows = [].slice.call(d.querySelectorAll('.row')), noHit = $('noHit');
  if (q) q.addEventListener('input', function () {
    var v = q.value.trim().toLowerCase(), shown = 0;
    rows.forEach(function (r) { var hit = !v || r.getAttribute('data-q').indexOf(v) >= 0; r.hidden = !hit; if (hit) shown++; });
    if (noHit) noHit.hidden = shown > 0;
  });

  /* copy the WhatsApp numbers of the rows on screen */
  var copy = $('copy');
  if (copy) copy.addEventListener('click', function () {
    var nums = rows.filter(function (r) { return !r.hidden; }).map(function (r) { return r.getAttribute('data-phone'); });
    var text = nums.join('\n');
    var done = function () { copy.textContent = 'Copied ' + nums.length + ' number' + (nums.length === 1 ? '' : 's'); setTimeout(function () { copy.textContent = 'Copy numbers'; }, 2500); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      var t = d.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.className = 'sr';
      d.body.appendChild(t); t.select(); try { d.execCommand('copy'); done(); } catch (e) { /* ignore */ } d.body.removeChild(t);
    }
  });

  /* menu drawer (phones) */
  var side = $('side'), scrim = $('scrim'), menuBtn = $('menuBtn');
  function drawer(open) {
    if (!side) return;
    side.classList.toggle('open', open); if (scrim) scrim.hidden = !open;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (menuBtn) menuBtn.addEventListener('click', function () { drawer(!side.classList.contains('open')); });
  if (scrim) scrim.addEventListener('click', function () { drawer(false); pop(false); });

  /* colours + light / dark (bottom-left settings, like the Meshines dashboards) */
  var themePop = $('themePop'), themeBtn = $('themeBtn'), setBtn = $('setBtn');
  function mark() {
    var mode = root.getAttribute('data-mode') || 'light', acc = root.getAttribute('data-accent') || 'navy';
    [].forEach.call(d.querySelectorAll('[data-mode]:not(html)'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false'); });
    [].forEach.call(d.querySelectorAll('[data-accent]:not(html)'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-accent') === acc ? 'true' : 'false'); });
  }
  function pop(open) {
    if (!themePop) return;
    themePop.hidden = !open;
    if (themeBtn) themeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { mark(); var first = themePop.querySelector('button'); if (first) first.focus(); }
  }
  if (themeBtn) themeBtn.addEventListener('click', function (e) { e.stopPropagation(); pop(themePop.hidden); });
  if (setBtn) setBtn.addEventListener('click', function (e) { e.stopPropagation(); pop(themePop.hidden); });
  if (themePop) {
    themePop.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-mode')) { root.setAttribute('data-mode', b.getAttribute('data-mode')); save('rc-admin-mode', b.getAttribute('data-mode')); }
      if (b.hasAttribute('data-accent')) { root.setAttribute('data-accent', b.getAttribute('data-accent')); save('rc-admin-accent', b.getAttribute('data-accent')); }
      mark();
    });
    d.addEventListener('click', function () { pop(false); });
  }
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { pop(false); drawer(false); } });
  mark();
})();

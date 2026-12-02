/* Rich MBA · 1 Day Business Clarity — page script v2 (no libraries). */
(function () {
  'use strict';
  window.__rc = 1;
  var d = document, root = d.documentElement, body = d.body;
  root.classList.remove('no-js'); root.classList.add('js'); // also when this file arrived late on slow data
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var START = Date.parse(body.getAttribute('data-start'));
  var END = Date.parse(body.getAttribute('data-end'));
  var EVENT = body.getAttribute('data-event');
  // Free hosting version: the page is built once, so the phone works out the next Friday 7 PM IST itself
  // (next Friday once this Friday's session has ended) and updates the dates on the page.
  if (body.getAttribute('data-auto') === '1' && !isNaN(START) && !isNaN(END)) {
    (function () {
      var IST = 330 * 60000, mins = Math.round((END - START) / 60000), n = new Date(Date.now() + IST);
      var add = (5 - n.getUTCDay() + 7) % 7;
      if (add === 0 && n.getUTCHours() * 60 + n.getUTCMinutes() >= 19 * 60 + mins) add = 7;
      var s = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + add, 19, 0) - IST;
      var p = new Date(s + IST), mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.getUTCMonth()];
      START = s; END = s + mins * 60000;
      EVENT = p.getUTCFullYear() + '-' + ('0' + (p.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + p.getUTCDate()).slice(-2);
      var put = function (k, v) { [].forEach.call(d.querySelectorAll('[data-ev="' + k + '"]'), function (el) { el.textContent = v; }); };
      put('label', 'Friday, ' + p.getUTCDate() + ' ' + mon); put('day', String(p.getUTCDate())); put('mon', mon);
      put('year', String(new Date(Date.now() + IST).getUTCFullYear()));
    })();
  }
  var KEY = 'rc-reg';
  var $ = function (id) { return d.getElementById(id); };
  function save(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function load(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function focusQuiet(el) { if (!el) return; try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }

  /* ---------- Meta Pixel (only when an id is set in config.json; loads after the page) ---------- */
  var PIXEL = body.getAttribute('data-pixel');
  var queue = [];
  function track(name, params, id, custom) {
    if (!PIXEL) return;
    var args = [custom ? 'trackCustom' : 'track', name, params || {}];
    if (id) args.push({ eventID: id });
    if (window.fbq) window.fbq.apply(null, args); else queue.push(args);
  }
  if (PIXEL) {
    var booted = false;
    var boot = function () {
      if (booted) return;
      booted = true;
      /* standard Meta Pixel base code */
      !function (f, b, e, v, n, t, s) {
        if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
        if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
        t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
      }(window, d, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', PIXEL);
      window.fbq('track', 'PageView');
      queue.forEach(function (a) { window.fbq.apply(null, a); }); queue = [];
    };
    var later = function () { ('requestIdleCallback' in window) ? requestIdleCallback(boot, { timeout: 3000 }) : setTimeout(boot, 1500); };
    if (d.readyState === 'complete') later(); else window.addEventListener('load', later);
  }

  /* ---------- Header: hide on scroll down, show on scroll up ---------- */
  var bar = $('bar'), lastY = window.pageYOffset, ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.pageYOffset;
      if (y > lastY + 6 && y > 220) bar.classList.add('hide');
      else if (y < lastY - 6 || y < 220) bar.classList.remove('hide');
      lastY = y; ticking = false;
    });
  }, { passive: true });

  /* ---------- Smoother scrolling on slower laptops: the decorative moving parts (logo and video rows,
                 rings, shine, live dot) hold still while the page is being scrolled and carry on right after. ---------- */
  var root = d.documentElement, scrolling = false, scrollTimer = 0;
  window.addEventListener('scroll', function () {
    if (!scrolling) { scrolling = true; root.classList.add('rc-scrolling'); }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { scrolling = false; root.classList.remove('rc-scrolling'); }, 200);
  }, { passive: true });

  /* ---------- Instagram reels: arrows move one page (6 reels); phones can also swipe ---------- */
  (function igFeed() {
    var tr = $('igTrack'), pv = $('igPrev'), nx = $('igNext');
    if (!tr || !pv || !nx || nx.hidden) return;
    var sync = function () {
      var max = tr.scrollWidth - tr.clientWidth - 4;
      pv.hidden = tr.scrollLeft <= 4; nx.hidden = tr.scrollLeft >= max;
    };
    var go = function (dir) { tr.scrollBy({ left: dir * (tr.clientWidth + 2), behavior: reduce ? 'auto' : 'smooth' }); };
    pv.addEventListener('click', function () { go(-1); });
    nx.addEventListener('click', function () { go(1); });
    var t = false;
    tr.addEventListener('scroll', function () { if (t) return; t = true; requestAnimationFrame(function () { t = false; sync(); }); }, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  })();

  /* ---------- Reveal on scroll ---------- */
  var reveals = d.querySelectorAll('.reveal');
  var finePointer = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches; // laptop/PC: no fade-in
  if ('IntersectionObserver' in window && !reduce && !finePointer) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    Array.prototype.forEach.call(reveals, function (el) { io.observe(el); });
  } else {
    Array.prototype.forEach.call(reveals, function (el) { el.classList.add('in'); });
  }

  /* ---------- Countdown ---------- */
  var cd = d.querySelector('[data-count]');
  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function tick() {
    if (!cd || isNaN(START)) return;
    var now = Date.now();
    if (now >= START && now < END + 30 * 60000) {
      cd.className = 'count live';
      cd.innerHTML = '<span class="dot" aria-hidden="true"></span>Live now on Zoom';
      return setTimeout(tick, 30000);
    }
    if (now >= END + 30 * 60000) { cd.textContent = ''; return; }
    var s = Math.floor((START - now) / 1000);
    cd.querySelector('[data-d]').textContent = two(Math.floor(s / 86400));
    cd.querySelector('[data-h]').textContent = two(Math.floor(s % 86400 / 3600));
    cd.querySelector('[data-m]').textContent = two(Math.floor(s % 3600 / 60));
    cd.querySelector('[data-s]').textContent = two(s % 60);
    setTimeout(tick, 1000 - (now % 1000));
  }
  tick();

  /* ---------- Moving rows (logos, member videos) stop while off screen: smoother scrolling ---------- */
  if ('IntersectionObserver' in window) {
    var mio = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('rc-still', !e.isIntersecting); }); }, { rootMargin: '100px 0px' });
    [].forEach.call(d.querySelectorAll('.marquee, .vrow'), function (el) { mio.observe(el); });
  }

  /* ---------- Hero background: real Rich MBA event photos, slow zoom + cross-fade.
                 Extra photos load after the page is ready; pauses when off screen. ---------- */
  (function slides() {
    var box = $('heroBg');
    if (!box) return;
    var more = (box.getAttribute('data-more') || '').split(',').filter(Boolean);
    if (reduce || !more.length) return;
    var imgs = [box.querySelector('.hb')], idx = 0, z = 1, timer = 0, visible = true;
    function schedule() { clearTimeout(timer); if (visible && !d.hidden) timer = setTimeout(next, 6000); }
    function next() {
      if (imgs.length < 2) return schedule();
      var cur = imgs[idx], nx = imgs[(idx + 1) % imgs.length];
      if (!nx || !nx.complete || !nx.naturalWidth) return schedule(); // wait until the next photo has loaded
      nx.style.zIndex = String(++z);
      nx.classList.add('on');
      setTimeout(function () { cur.classList.remove('on'); }, 1900);
      idx = (idx + 1) % imgs.length;
      schedule();
    }
    function addRest() {
      more.forEach(function (item) {
        var parts = item.split('|'), im = new Image();
        im.className = 'hb'; im.alt = ''; im.width = 1024; im.height = 576; im.decoding = 'async'; im.src = parts[0];
        if (parts[1]) im.style.objectPosition = parts[1] + ' 50%'; // keep the people in view
        if (parts[2]) { im.sizes = '(max-width: 480px) 100vw, 480px'; im.srcset = parts[0] + ' ' + parts[2] + 'w'; }
        box.appendChild(im); imgs.push(im);
      });
      schedule();
    }
    var go = function () { ('requestIdleCallback' in window) ? requestIdleCallback(addRest, { timeout: 2500 }) : setTimeout(addRest, 1200); };
    if (d.readyState === 'complete') go(); else window.addEventListener('load', go);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) schedule(); else clearTimeout(timer); }).observe(box);
    d.addEventListener('visibilitychange', function () { if (d.hidden) clearTimeout(timer); else schedule(); });
  })();

  /* ---------- Hero video: plays silently while on screen; "Tap for sound" restarts it with sound.
                 On Data Saver, slow 2G or "reduce motion" it waits for a tap instead. ---------- */
  var hv = $('hv'), hvp = $('hvplay'), hvs = $('hvsound');
  if (hv && hvp && hvs) {
    var card = hv.parentNode, withSound = false;
    var conn = navigator.connection || {};
    var autoOk = !reduce && !conn.saveData && !/(^|-)2g$/.test(conn.effectiveType || '') && ('IntersectionObserver' in window);
    var tapToPlay = function () { hvp.hidden = false; hvs.hidden = true; card.classList.remove('live'); };
    var playMuted = function () {
      if (withSound) return;
      hv.muted = true; hv.loop = true;
      hvp.hidden = true; hvs.hidden = false; card.classList.add('live');
      var p = hv.play();
      if (p && p.catch) p.catch(function (err) { if (!err || err.name !== 'AbortError') tapToPlay(); });
    };
    var soundOn = function () {
      withSound = true;
      hv.muted = false; hv.loop = false; hv.controls = true;
      var full = hv.getAttribute('data-full');
      if (full && hv.getAttribute('src') !== full) { hv.preload = 'auto'; hv.src = full; } // the full film with sound loads only now
      try { hv.currentTime = 0; } catch (x) { /* not loaded yet */ }
      card.classList.add('playing'); card.classList.remove('live');
      hvp.hidden = true; hvs.hidden = true;
      var p = hv.play(); if (p && p.catch) p.catch(function () {});
      track('WatchVideo', null, null, true);
    };
    hvp.addEventListener('click', soundOn);
    hvs.addEventListener('click', soundOn);
    hv.addEventListener('ended', function () { // back to the silent preview
      withSound = false; hv.controls = false; card.classList.remove('playing');
      if (autoOk) { hvs.hidden = false; card.classList.add('live'); playMuted(); } else tapToPlay();
    });
    if (autoOk) {
      hvp.hidden = true; hvs.hidden = false; card.classList.add('live');
      // the short silent preview starts only after the page has finished loading, so it never slows the first view
      var startPreview = function () {
        hv.preload = 'auto';
        new IntersectionObserver(function (es) {
          if (es[0].isIntersecting) { if (!withSound) playMuted(); }
          else if (!hv.paused) hv.pause();
        }, { threshold: 0.35 }).observe(card);
      };
      var later = function () { ('requestIdleCallback' in window) ? requestIdleCallback(startPreview, { timeout: 1500 }) : setTimeout(startPreview, 600); };
      if (d.readyState === 'complete') later(); else window.addEventListener('load', later);
    }
  }

  /* ---------- Registration sheet (bottom sheet; the phone's Back button closes it) ---------- */
  var app = $('app'), reg = $('register'), panel = $('regPanel'), dock = $('dock');
  var form = $('reg'), done = $('done'), alertBox = $('alert'), btn = $('submit');
  var dockBtn = dock.querySelector('.btn-gold');
  var opened = false, pushed = false, lastFocus = null;
  function openSheet(e, noPush) {
    if (e) e.preventDefault();
    if (opened) return;
    opened = true; lastFocus = d.activeElement;
    reg.classList.add('open'); root.classList.add('lock');
    reg.setAttribute('role', 'dialog'); reg.setAttribute('aria-modal', 'true');
    app.setAttribute('inert', ''); dock.setAttribute('inert', '');
    if (!noPush) { try { history.pushState({ rcSheet: 1 }, '', '#register'); pushed = true; } catch (x) { pushed = false; } }
    var fine = window.matchMedia && matchMedia('(pointer: fine)').matches;
    setTimeout(function () { focusQuiet(!done.hidden ? done : (fine ? $('f-name') : panel)); }, reduce ? 0 : 380);
    track('OpenForm', null, null, true);
  }
  function closeSheet(fromPop) {
    if (!opened) return;
    opened = false;
    reg.classList.remove('open'); root.classList.remove('lock');
    reg.removeAttribute('role'); reg.removeAttribute('aria-modal');
    app.removeAttribute('inert'); dock.removeAttribute('inert');
    if (pushed && !fromPop) { pushed = false; history.back(); }
    else { pushed = false; if (location.hash === '#register') { try { history.replaceState(null, '', location.pathname + location.search); } catch (x) { /* ignore */ } } }
    if (lastFocus && lastFocus !== body) focusQuiet(lastFocus);
  }
  window.addEventListener('popstate', function () { if (opened) { pushed = false; closeSheet(true); } });
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-open]');
    if (a) openSheet(e);
  });
  $('regClose').addEventListener('click', function () { closeSheet(false); });
  reg.addEventListener('click', function (e) { if (e.target === reg) closeSheet(false); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && opened) closeSheet(false); });

  /* ---------- Sticky bottom bar: appears once the main button has scrolled away ---------- */
  var heroCta = $('heroCta');
  function showDock(on) { dock.classList.toggle('show', on); dock.setAttribute('aria-hidden', on ? 'false' : 'true'); dockBtn.tabIndex = on ? 0 : -1; }
  if ('IntersectionObserver' in window && heroCta) {
    // visible whenever the big gold button is not on screen (before it on small phones, and after it)
    new IntersectionObserver(function (es) { showDock(!es[0].isIntersecting); }).observe(heroCta);
  } else showDock(true);
  function dockRegistered(data) {
    if (data) {
      dock.classList.add('done'); dockBtn.textContent = 'Join the Community'; dockBtn.href = data.whatsapp || '#';
      dockBtn.removeAttribute('data-open'); dockBtn.target = '_blank'; dockBtn.rel = 'noopener';
    } else {
      dock.classList.remove('done'); dockBtn.textContent = 'Reserve Free Seat'; dockBtn.href = '#register';
      dockBtn.setAttribute('data-open', ''); dockBtn.removeAttribute('target');
    }
  }

  /* ---------- Form ---------- */
  var busy = false, staleRetry = false;
  Array.prototype.forEach.call(form.querySelectorAll('select'), function (s) {
    var mark = function () { s.classList.toggle('empty', !s.value); };
    mark(); s.addEventListener('change', mark);
  });
  form.addEventListener('input', function (e) { if (e.target.name) clearErr(e.target.name); });
  form.addEventListener('change', function (e) { if (e.target.name) clearErr(e.target.name); });
  function wrapOf(name) { return form.querySelector('[data-f="' + name + '"]'); }
  function clearErr(name) {
    var w = wrapOf(name); if (!w || !w.classList.contains('bad')) return;
    w.classList.remove('bad');
    var e = $('e-' + name); if (e) e.textContent = '';
    var inp = w.querySelector('input,select'); if (inp) inp.removeAttribute('aria-invalid');
  }
  function phoneOk(v) {
    var s = (v || '').trim(), dg = s.replace(/\D/g, '');
    if (s.charAt(0) === '+') return dg.indexOf('91') === 0 ? /^91[6-9]\d{9}$/.test(dg) : dg.length >= 8 && dg.length <= 15;
    return /^0?[6-9]\d{9}$/.test(dg) || /^91[6-9]\d{9}$/.test(dg) || /^00\d{8,15}$/.test(dg);
  }
  function values() {
    var fd = new FormData(form), o = {};
    fd.forEach(function (v, k) { o[k] = typeof v === 'string' ? v.trim() : ''; });
    return o;
  }
  function check(v) {
    var e = {};
    if (!v.name || v.name.length < 2) e.name = 'Please enter your name.';
    if (!phoneOk(v.phone)) e.phone = 'Please enter a valid WhatsApp number (10 digits).';
    if (!v.company || v.company.length < 2) e.company = 'Please enter your company name.';
    if (!v.field) e.field = 'Please choose your business field.';
    if (!v.teamSize) e.teamSize = 'Please choose your total team members.';
    if (!v.turnover) e.turnover = 'Please choose your annual turnover.';
    return e;
  }
  function showErrors(errs) {
    var first = null;
    ['name', 'phone', 'company', 'field', 'teamSize', 'turnover'].forEach(function (k) {
      if (!errs[k]) return;
      var w = wrapOf(k); if (!w) return;
      w.classList.add('bad');
      var el = $('e-' + k); if (el) el.textContent = errs[k];
      var inp = w.querySelector('input,select'); if (inp) inp.setAttribute('aria-invalid', 'true');
      if (!first) first = w;
    });
    if (first) {
      first.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      setTimeout(function () { focusQuiet(first.querySelector('input,select')); }, reduce ? 0 : 300);
    }
  }
  function showAlert(msg) {
    $('alert-text').textContent = msg;
    alertBox.hidden = false;
    alertBox.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  }
  function setBusy(on) {
    busy = on; btn.disabled = on; btn.classList.toggle('busy', on);
    btn.querySelector('.t').textContent = on ? 'Saving your seat…' : 'Join the Community for Link';
  }
  // Ad details from the link (utm_*, Facebook click id) and the page that sent the visitor. Kept for the
  // whole visit, so a reload or a cleaned-up address does not lose them.
  var TRACK = (function () {
    var q = new URLSearchParams(location.search), o = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) { var v = q.get(k); if (v) o[k] = v.slice(0, 100); });
    var fb = q.get('fbclid'); if (fb && /^[\w.-]{1,250}$/.test(fb)) o.fbclid = fb;
    if (d.referrer && d.referrer.indexOf(location.origin) !== 0) o.ref = d.referrer.slice(0, 200);
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('rc-track') || 'null'); } catch (e) { /* private mode */ }
    if (Object.keys(o).length) { try { sessionStorage.setItem('rc-track', JSON.stringify(o)); } catch (e) { /* private mode */ } return o; }
    return saved || {};
  })();
  function utm() { return Object.assign({}, TRACK); }
  var doneMsg = $('doneMsg'), openingText = doneMsg.textContent;
  // laptop or PC (not a phone or tablet): iPads that say "Mac" count as tablets
  var DESKTOP = !/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform || ''));
  function showDone(data, fresh) {
    form.hidden = true; done.hidden = false;
    doneMsg.textContent = fresh ? openingText : doneMsg.getAttribute('data-back');
    done.querySelector('[data-name]').textContent = data.name ? ', ' + data.name : '';
    $('wa').href = data.whatsapp || '#';
    // Laptop/PC: WhatsApp's own "Continue to WhatsApp Web" step often cannot open a community invite,
    // so show a QR code (scan with the phone) and a direct WhatsApp Web link instead of leaving the page.
    var code = /chat\.whatsapp\.com\/([\w-]+)/.exec(data.whatsapp || '');
    if (DESKTOP && code) {
      $('waPc').hidden = false;
      $('wa').target = '_blank';
      $('waWeb').href = 'https://web.whatsapp.com/accept?code=' + code[1];
      $('waWeb').hidden = false;
      doneMsg.textContent = doneMsg.getAttribute('data-pc');
    }
    dockRegistered(data);
    if (fresh) { panel.scrollTop = 0; setTimeout(function () { focusQuiet(done); }, 50); }
  }
  // One step: after the seat is saved, open the WhatsApp community straight away (same tab, so phones
  // open the WhatsApp app). A short pause lets the Meta Pixel "Lead" go out first.
  function goWhatsApp(link) {
    if (!link || !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(link)) return;
    // Laptop/PC: go straight into WhatsApp Web's join screen for the community (skips WhatsApp's
    // "download the app" page). If they come back, the QR code and buttons are still on the page.
    var code = /chat\.whatsapp\.com\/([\w-]+)/.exec(link);
    if (DESKTOP && code) link = 'https://web.whatsapp.com/accept?code=' + code[1];
    if (PIXEL && !window.fbq && boot) boot();
    setTimeout(function () { location.href = link; }, PIXEL ? 900 : 450);
  }
  // ---------- GitHub Pages version: the phone sends the sign-up straight to the company Google Form ----------
  // (one form answer = one row in the Google Sheet). The settings come from <script id="rc-cfg"> in the
  // built page. Google does not let another website read its reply, so a sent answer is treated as saved;
  // if the phone has no internet the customer sees "try again" and nothing is lost silently.
  var DIRECT = null, LOADED = Date.now();
  try { var cfgEl = $('rc-cfg'); if (cfgEl) DIRECT = JSON.parse(cfgEl.textContent); } catch (x) { DIRECT = null; }
  var FORM_KEYS = ['id', 'registered', 'event', 'name', 'phone', 'company', 'field', 'teamSize', 'turnover', 'times', 'utm_source', 'utm_medium', 'utm_campaign', 'from_ad'];
  function normPhone(raw) {
    var s = String(raw || '').trim();
    if (s.length > 20 || /[^\d\s+\-().]/.test(s)) return null;
    var dg = s.replace(/\D/g, '');
    if (s.charAt(0) === '+') { if (dg.indexOf('91') === 0) return /^91[6-9]\d{9}$/.test(dg) ? '+' + dg : null; return dg.length >= 8 && dg.length <= 15 ? '+' + dg : null; }
    if (/^[6-9]\d{9}$/.test(dg)) return '+91' + dg;
    if (/^0[6-9]\d{9}$/.test(dg)) return '+91' + dg.slice(1);
    if (/^91[6-9]\d{9}$/.test(dg)) return '+' + dg;
    if (/^00\d{8,15}$/.test(dg)) return '+' + dg.slice(2);
    return null;
  }
  function istStamp(ms) {
    var p = new Date(ms + 330 * 60000), h = p.getUTCHours();
    return p.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.getUTCMonth()] + ' ' + p.getUTCFullYear() + ', ' +
      (((h + 11) % 12) + 1) + ':' + ('0' + p.getUTCMinutes()).slice(-2) + (h < 12 ? ' AM' : ' PM');
  }
  function sendDirect(v) {
    if (busy) return;
    if (v.rc_extra || Date.now() - LOADED < 2500) return; // robots: hidden field filled, or faster than a person
    var phone = normPhone(v.phone);
    if (!phone) return showErrors({ phone: 'Please enter a valid WhatsApp number (10 digits).' });
    var prev = load(KEY);
    if (prev && prev.event === EVENT && prev.phone === phone && prev.whatsapp) { showDone(prev, true); return goWhatsApp(prev.whatsapp); } // already sent from this phone
    var t = utm(), src = String(t.utm_source || '').toLowerCase(), med = String(t.utm_medium || '').toLowerCase();
    var metaSrc = /^(fb|facebook|ig|instagram|meta|an|msg)/.test(src);
    var paid = /(^|[^a-z])(cpc|ppc|cpm|paid|ads?|paid_social|paidsocial|sponsored)([^a-z]|$)/.test(med);
    var id = ''; var rnd = new Uint8Array(6); (window.crypto || window.msCrypto).getRandomValues(rnd); for (var i = 0; i < 6; i++) id += ('0' + rnd[i].toString(16)).slice(-2);
    var cut = function (s, n) { return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); };
    var row = { id: id, registered: istStamp(Date.now()), event: EVENT, name: cut(v.name, 80), phone: phone, company: cut(v.company, 120), field: v.field, teamSize: v.teamSize, turnover: v.turnover, times: '1',
      utm_source: cut(t.utm_source, 60), utm_medium: cut(t.utm_medium, 60), utm_campaign: cut(t.utm_campaign, 100), from_ad: (metaSrc && paid) || (t.fbclid && (!src || metaSrc)) ? 'Yes' : 'No' };
    var body = new URLSearchParams();
    FORM_KEYS.forEach(function (k) { var val = String(row[k]); body.append(DIRECT.fields[k], /^[=+\-@]/.test(val) && k !== 'phone' ? "'" + val : val); });
    setBusy(true);
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    fetch(DIRECT.formResponse, { method: 'POST', mode: 'no-cors', body: body, signal: ctrl ? ctrl.signal : undefined })
      .then(function () {
        var data = { name: row.name.split(' ')[0], whatsapp: DIRECT.whatsapp, event: EVENT, id: id, phone: phone };
        save(KEY, data);
        showDone(data, true);
        track('Lead', { content_name: '1 Day Business Clarity', currency: 'INR', value: 0 }, id);
        goWhatsApp(data.whatsapp);
      })
      .catch(function (err) {
        showAlert(err && err.name === 'AbortError' ? 'The network is slow and the request timed out. Please try again.' : 'No internet connection. Please check your data and try again.');
      })
      .then(function () { clearTimeout(timer); setBusy(false); });
  }
  function submit(e) {
    if (e) e.preventDefault();
    if (busy) return;
    alertBox.hidden = true;
    var v = values();
    var errs = check(v);
    if (Object.keys(errs).length) return showErrors(errs);
    if (DIRECT) return sendDirect(v);
    var payload = Object.assign({}, v, utm());
    setBusy(true);
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000); // per try
    fetch('/api/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined, credentials: 'same-origin'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; });
    }).then(function (res) {
      if (res.status === 200 && res.j.ok) {
        if (!res.j.whatsapp) return showAlert('Thank you. Please tap "message us on WhatsApp" below to get the community link.');
        var data = { name: res.j.name || v.name.split(' ')[0], whatsapp: res.j.whatsapp, event: res.j.event || EVENT, id: res.j.id };
        save(KEY, data);
        showDone(data, true);
        var leadKey = 'rc-lead-' + res.j.id;
        if (res.j.first !== false && !load(leadKey)) { save(leadKey, 1); track('Lead', { content_name: '1 Day Business Clarity', currency: 'INR', value: 0 }, res.j.id); }
        goWhatsApp(data.whatsapp);
      } else if (res.status === 409 && res.j.code === 'stale' && !staleRetry) {
        // the page was open for days: get a fresh form code, wait a moment (the server refuses
        // robot-speed submits) and send again automatically
        staleRetry = true;
        var tctrl = 'AbortController' in window ? new AbortController() : null;
        setTimeout(function () { if (tctrl) tctrl.abort(); }, 10000);
        return fetch('/api/token', { credentials: 'same-origin', signal: tctrl ? tctrl.signal : undefined }).then(function (r) { return r.json(); })
          .then(function (j) { if (j && j.t) form.elements.t.value = j.t; return new Promise(function (ok) { setTimeout(function () { ok('again'); }, 2800); }); });
      } else if (res.status === 400 && res.j.errors) {
        showErrors(res.j.errors);
      } else {
        showAlert(res.j.message || 'We could not save your seat. Please try again.');
      }
    }).catch(function (err) {
      showAlert(err && err.name === 'AbortError'
        ? 'The network is slow and the request timed out. Please try again.'
        : 'No internet connection. Please check your data and try again.');
    }).then(function (next) { clearTimeout(timer); setBusy(false); if (next === 'again') submit(); else staleRetry = false; });
  }
  form.addEventListener('submit', submit);
  // free hosting version: the page has no form code built in, so get a fresh one when the page opens
  if (!DIRECT && form.elements.t && !form.elements.t.value) {
    fetch('/api/token', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.t && !form.elements.t.value) form.elements.t.value = j.t; }).catch(function () { /* the send asks again */ });
  }
  $('retry').addEventListener('click', function () { submit(); });
  $('again').addEventListener('click', function () {
    save(KEY, null); form.reset();
    Array.prototype.forEach.call(form.querySelectorAll('select'), function (s) { s.classList.add('empty'); });
    done.hidden = true; form.hidden = false; dockRegistered(null);
    panel.scrollTop = 0; focusQuiet($('f-name'));
  });
  $('wa').addEventListener('click', function () { track('JoinWhatsApp', null, null, true); });
  dockBtn.addEventListener('click', function () { if (dock.classList.contains('done')) track('JoinWhatsApp', null, null, true); });

  // back from WhatsApp (page restored from memory): the "Opening WhatsApp…" text is out of date
  window.addEventListener('pageshow', function (e) { if (e.persisted && !done.hidden) doneMsg.textContent = doneMsg.getAttribute('data-back'); });

  var saved = load(KEY);
  if (saved && saved.event === EVENT && saved.whatsapp) showDone(saved, false);
  if (location.hash === '#register') openSheet(null, true);

  /* ---------- Member videos: left / right arrows (hidden at the ends) ---------- */

  /* ---------- Member story videos ---------- */
  var modal = $('vmodal'), frame = $('vframe');
  function embed(url, kind) {
    var m;
    if (kind === 'file') return { html: '<video src="' + url.replace(/"/g, '') + '" controls autoplay playsinline controlslist="nodownload"></video>', tall: true };
    if (kind === 'youtube' && (m = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/))) {
      return { html: '<iframe src="https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0&playsinline=1" title="Member story video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>', tall: /shorts\//.test(url) };
    }
    if (kind === 'drive' && (m = url.match(/\/d\/([\w-]{20,})/) || url.match(/[?&]id=([\w-]{20,})/))) {
      return { html: '<iframe src="https://drive.google.com/file/d/' + m[1] + '/preview" title="Member story video" allow="autoplay; fullscreen" allowfullscreen></iframe>', tall: true };
    }
    return null;
  }
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-video]');
    if (!a || !modal || typeof modal.showModal !== 'function') return;
    var em = embed(a.getAttribute('href'), a.getAttribute('data-video'));
    if (!em) return; // other links (e.g. Instagram) open in a new tab
    e.preventDefault();
    frame.className = 'vframe' + (em.tall ? '' : ' wide');
    frame.innerHTML = em.html;
    modal.showModal();
    if (window.__rcVideoOpened) window.__rcVideoOpened();
    track('WatchStory', null, null, true);
  });
  if (modal) {
    var vPushed = false, vFromPop = false;
    var closeV = function () { if (modal.open) modal.close(); };
    $('vclose').addEventListener('click', closeV);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeV(); });
    modal.addEventListener('close', function () {
      var v = frame.querySelector('video'); if (v) { try { v.pause(); } catch (x) { /* ignore */ } }
      frame.innerHTML = '';
      if (vPushed && !vFromPop) { vPushed = false; history.back(); }
      vPushed = false; vFromPop = false;
    });
    window.addEventListener('popstate', function () { if (modal.open) { vFromPop = true; vPushed = false; modal.close(); } });
    window.__rcVideoOpened = function () { try { history.pushState({ rcVideo: 1 }, '', '#video'); vPushed = true; } catch (x) { vPushed = false; } };
  }
})();

/* بيت الشفاء — سكربت مشترك لكل الصفحات:
   بادج «مفتوح دلوقتي» · مشاركة على واتساب · خريطة بتحمّل عند الطلب ·
   أقرب مواعيد النهاردة في صفحة الحجز · فورم الإلغاء وفورم السؤال */
(function () {
  'use strict';

  /* ---------- ٠) إنترو: اللوجو بيظهر ويروح مكانه في الهيدر، وبعده الاسم بيترسم ---------- */
  (function intro() {
    if (!document.documentElement.className.match(/bs-intro-on/)) return;
    var root = document.documentElement;
    var lock = document.querySelector('.topbar .brand-lockup');
    var ov = null, guard = null, finished = false;

    function clear() {
      if (finished) return;
      finished = true;
      if (guard) clearTimeout(guard);
      try { root.className = root.className.replace(/\s*bs-intro-on/g, ''); } catch (e) {}
      if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
      ov = null;
      if (lock) { lock.style.transition = ''; lock.style.clipPath = ''; lock.style.webkitClipPath = ''; }
    }
    /* فشل آمن: مهما حصل، الصفحة تفتح عادي في أقل من ٣ ثواني */
    guard = setTimeout(clear, 2800);

    try {
      if (!lock) { clear(); return; }
      var r = lock.getBoundingClientRect();
      if (!r.width) { clear(); return; }
      var vw = window.innerWidth, vh = window.innerHeight;
      var CLIP = 'inset(0 0 0 65.5%)';   /* اللوجو بس من غير الاسم */
      var markFrac = 0.345;              /* نسبة عرض اللوجو من الصورة */

      ov = document.createElement('div');
      ov.className = 'bs-intro2';
      ov.setAttribute('aria-hidden', 'true');

      var cl = document.createElement('img');
      cl.className = 'bs-intro-mark';
      cl.src = lock.currentSrc || lock.src;
      cl.alt = '';
      cl.setAttribute('aria-hidden', 'true');

      var M0 = Math.min(150, Math.round(vw * 0.42));
      var W0 = M0 / markFrac;
      var H0 = W0 * (r.height / r.width);
      var sx = vw / 2 - W0 + M0 / 2;
      var sy = vh * 0.45 - H0 / 2;

      cl.style.left = r.left + 'px';
      cl.style.top = r.top + 'px';
      cl.style.width = r.width + 'px';
      cl.style.height = r.height + 'px';
      cl.style.clipPath = CLIP;
      cl.style.webkitClipPath = CLIP;
      cl.style.transform = 'translate(' + (sx - r.left) + 'px,' + (sy - r.top) + 'px) scale(' + (W0 / r.width) + ')';
      ov.appendChild(cl);
      document.body.appendChild(ov);
      void cl.offsetWidth;   /* نضمن إن المتصفح رسم الحالة الأولى */

      requestAnimationFrame(function () { cl.style.opacity = '1'; });

      /* ١) يظهر في النص، ٢) بعدها يطير لمكانه في الهيدر */
      setTimeout(function () {
        if (finished) return;
        cl.style.transition = 'transform .55s cubic-bezier(.2,.75,.2,1)';
        cl.style.transform = 'translate(0,0) scale(1)';
      }, 380);

      setTimeout(function () {
        if (finished) return;
        ov.className = 'bs-intro2 out';
        setTimeout(function () {
          if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
          ov = null;
        }, 240);
        setTimeout(function () {
          if (!lock) return;
          lock.style.transition = 'clip-path .62s ease, -webkit-clip-path .62s ease';
          lock.style.clipPath = 'inset(0 0 0 0)';
          lock.style.webkitClipPath = 'inset(0 0 0 0)';
          setTimeout(clear, 760);
        }, 140);
      }, 1000);
    } catch (e) { clear(); }
  })();

  var WA = '201099639498';
  var OPEN_H = 17, CLOSE_H = 23;

  function $(id) { return document.getElementById(id); }
  function waOpen(text) {
    var url = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text);
    var w = window.open(url, '_blank');
    if (!w) location.href = url;
  }

  /* ---------- ١) مفتوح دلوقتي ---------- */
  (function openBadge() {
    var els = document.querySelectorAll('[data-open]');
    if (!els.length) return;
    var now = new Date();
    var h = now.getHours() + now.getMinutes() / 60;
    var open = h >= OPEN_H && h < CLOSE_H;
    var txt = open ? 'مفتوح دلوقتي — لحد ١١ مساءً' : 'مقفول دلوقتي — بنفتح ٥ مساءً';
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = txt;
      if (open) els[i].className += ' is-open';
    }
  })();

  /* ---------- ٢) مشاركة لينك الحجز على واتساب ---------- */
  (function share() {
    var btns = document.querySelectorAll('[data-share]');
    if (!btns.length) return;
    var base = location.href.replace(/[^\/]*$/, '');
    var text = 'احجز دورك في عيادة بيت الشفاء: ' + base + 'booking.html';
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function (e) {
        e.preventDefault();
        if (navigator.share) {
          navigator.share({ title: 'بيت الشفاء', text: text, url: base + 'booking.html' }).catch(function () {});
          return;
        }
        window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      });
    }
  })();

  /* ---------- ٣) الخريطة: بتتحمّل لما تضغط (عشان السرعة) ---------- */
  (function map() {
    var btn = document.querySelector('[data-map]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var q = btn.getAttribute('data-map');
      var box = document.createElement('div');
      box.className = 'map-frame';
      var f = document.createElement('iframe');
      f.src = 'https://maps.google.com/maps?q=' + encodeURIComponent(q) + '&z=16&hl=ar&output=embed';
      f.loading = 'lazy';
      f.title = 'خريطة مكان العيادة';
      f.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
      box.appendChild(f);
      btn.parentNode.replaceChild(box, btn);
    });
  })();

  /* ---------- ٤) أقرب ٣ مواعيد النهاردة (صفحة الحجز) ---------- */
  (function quick() {
    var box = $('quickChips');
    if (!box) return;
    function fill() {
      var slots = document.querySelectorAll('#slots .slot:not(:disabled)');
      box.innerHTML = '';
      if (!slots.length) {
        box.innerHTML = '<p class="quick-none">مفيش مواعيد فاضلة النهاردة — جرّب بكرة أو اختار يوم تاني من تحت.</p>';
        return;
      }
      for (var i = 0; i < slots.length && i < 3; i++) {
        (function (src) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'quick-chip';
          b.textContent = src.textContent;
          b.addEventListener('click', function () {
            var all = document.querySelectorAll('#slots .slot');
            for (var k = 0; k < all.length; k++) all[k].classList.remove('is-on');
            src.click();
            b.classList.add('is-on');
            try { $('slots').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
          });
          box.appendChild(b);
        })(slots[i]);
      }
    }
    fill();
    var dates = $('dates');
    if (dates) dates.addEventListener('click', function () { setTimeout(fill, 60); });
    /* القايمة بتترسم تاني لما المواعيد المحجوزة توصل من السيرفر — بنحدّث الشرائط معاها
       عشان المحجوز ميظهرش فوق خالص */
    var grid = $('slots');
    if (grid && window.MutationObserver) {
      var mo = new MutationObserver(function () { fill(); });
      mo.observe(grid, { childList: true });
    }
  })();

  /* ---------- ٥) فورم تعديل/إلغاء الحجز ---------- */
  (function cancelForm() {
    var f = $('cancelForm');
    if (!f) return;
    var err = $('cancelErr');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var phone = ($('cPhone').value || '').replace(/[^\d+]/g, '');
      var num = ($('cNum').value || '').trim();
      var type = $('cType').value;
      var when = ($('cWhen').value || '').replace(/\s+/g, ' ').trim();
      if (phone.length < 10) {
        err.hidden = false; err.textContent = 'اكتب رقم الموبايل اللي حجزت بيه.';
        $('cPhone').focus(); return;
      }
      err.hidden = true;
      var L = ['طلب ' + type + ' — عيادة بيت الشفاء', '', 'الموبايل: ' + phone];
      if (num) L.push('رقم الحجز: ' + num);
      if (when) L.push('التفاصيل: ' + when);
      L.push('', '(من صفحة تعديل أو إلغاء الحجز)');
      waOpen(L.join('\n'));
    });
  })();

  /* ---------- ٦) فورم «اسأل قبل ما تيجي» ---------- */
  (function askForm() {
    var f = $('askForm');
    if (!f) return;
    var err = $('askErr');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = ($('aName').value || '').replace(/\s+/g, ' ').trim();
      var phone = ($('aPhone').value || '').replace(/[^\d+]/g, '');
      var q = ($('aQ').value || '').replace(/\s+/g, ' ').trim();
      if (name.length < 2) { err.hidden = false; err.textContent = 'اكتب اسمك.'; $('aName').focus(); return; }
      if (phone.length < 10) { err.hidden = false; err.textContent = 'اكتب رقم موبايل صحيح.'; $('aPhone').focus(); return; }
      if (q.length < 5) { err.hidden = false; err.textContent = 'اكتب سؤالك.'; $('aQ').focus(); return; }
      err.hidden = true;
      waOpen(['سؤال قبل الحضور — عيادة بيت الشفاء', '', 'الاسم: ' + name, 'الموبايل: ' + phone, '', q, '', '(من صفحة اسأل قبل ما تيجي)'].join('\n'));
    });
  })();

  /* ---------- ٧) عدد الحجوزات الحقيقي (من غير أرقام وهمية) ---------- */
  (function stats() {
    var API = window.CLINIC_API || {};
    var box = document.getElementById('proof');
    var numEl = document.getElementById('proofNum');
    if (!box || !numEl) return;
    function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+d); }); }
    function today() {
      var d = new Date();
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    function show(n) {
      if (!(n > 0)) { box.hidden = true; return; }
      numEl.textContent = ar(n);
      box.hidden = false;
    }
    function load() {
      if (API.type === 'gas' && API.url) {
        fetch(API.url + '?action=count&date=' + today()).then(function (r) { return r.json(); })
          .then(function (j) { show(parseInt(j && j.count, 10) || 0); }).catch(function () {});
      } else if (API.type === 'firebase' && API.db) {
        fetch(API.db + '/bookings/' + today() + '.json').then(function (r) { return r.json(); })
          .then(function (v) { show(parseInt(v && v.n, 10) || 0); }).catch(function () {});
      }
    }
    window.ClinicStats = {
      bump: function () {
        if (API.type === 'gas' && API.url) {
          fetch(API.url + '?action=book&date=' + today()).catch(function () {});
        } else if (API.type === 'firebase' && API.db) {
          var u = API.db + '/bookings/' + today() + '.json';
          fetch(u).then(function (r) { return r.json(); }).then(function (v) {
            var n = (parseInt(v && v.n, 10) || 0) + 1;
            return fetch(u, { method: 'PUT', body: JSON.stringify({ n: n }) });
          }).catch(function () {});
        }
      }
    };
    load();
  })();


  /* ---------- ١١) صورة الهيرو: تظهر لما تجهز من غير ما توقف الصفحة ---------- */
  (function heroImg() {
    var img = document.querySelector('.hero-photo img');
    if (!img || !img.classList) return;
    if (img.complete && img.naturalWidth) return;
    img.classList.add('img-pending');
    function done() { img.classList.remove('img-pending'); }
    img.addEventListener('load', done);
    img.addEventListener('error', done);
  })();

})();

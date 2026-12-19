/* بيت الشفاء — motion layer
   سكرول ريفيل خفيف · عدّادات · إيقاف الحركة في الخلفية
   transform/opacity بس، وشبكة أمان بتكشف أي عنصر متأخر. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduce = false;
  try {
    reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {}

  function arabic(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+d); });
  }

  function countUp(el) {
    if (el.__counted) return;
    el.__counted = true;
    var target = parseInt(el.getAttribute('data-count'), 10);
    if (isNaN(target)) return;
    if (reduce) { el.textContent = arabic(target); return; }
    var start = 0, dur = 700;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = arabic(Math.round(target * eased));
      if (p < 1) window.requestAnimationFrame(step);
      else el.textContent = arabic(target);
    }
    window.requestAnimationFrame(step);
  }

  function show(el) {
    if (!el || el.__shown) return;
    el.__shown = true;
    el.classList.add('rv-in');
    var nums = el.querySelectorAll('[data-count]');
    for (var i = 0; i < nums.length; i++) countUp(nums[i]);
    window.setTimeout(function () { el.classList.add('rv-done'); }, 700);
  }

  var items = [].slice.call(document.querySelectorAll('[data-rv]'));
  var pending = items.slice();

  function revealAll() {
    for (var i = 0; i < pending.length; i++) show(pending[i]);
    pending = [];
  }

  if (items.length) {
    if (reduce || !('IntersectionObserver' in window)) {
      revealAll();
    } else {
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          var t = entries[i].target;
          io.unobserve(t);
          show(t);
          var at = pending.indexOf(t);
          if (at > -1) pending.splice(at, 1);
        }
      }, { rootMargin: '0px 0px 12% 0px', threshold: 0 });
      for (var j = 0; j < items.length; j++) io.observe(items[j]);

      /* شبكة أمان: مفيش عنصر يفضل مخفي أكتر من ١.٢ ثانية */
      window.setTimeout(revealAll, 1200);
      /* وكمان أول ما الصفحة تتخفي أو يحصل أي مشكلة في الرسم */
      window.addEventListener('load', function () { window.setTimeout(revealAll, 600); });
    }
  }

  /* إيقاف الحركة في الخلفية لما التاب مش ظاهر */
  var hidden = false;
  document.addEventListener('visibilitychange', function () {
    var h = !!document.hidden;
    if (h === hidden) return;
    hidden = h;
    root.classList.toggle('fx-paused', h);
  });
})();

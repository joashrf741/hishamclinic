/* ============================================================
   عيادة د. هشام أحمد — صفحة الحجز
   كل الإعدادات في CONFIG اللي تحت. عدّلها وبس.
   ============================================================ */

var CONFIG = {

  /* فتح/قفل رفع الصور. مقفول دلوقتي لحد ما الدكتور يوافق على فتحه،
     والكود كله موجود — يكفي تحوّلها true. */
  allowUploads: false,

  /* رقم واتساب العيادة اللي هيوصل عليه الحجز — صيغة دولية،
     من غير + ومن غير 00. مثال: '201099639498' */
  clinicPhone: '201229912801',

  /* مفتاح CallMeBot للرقم اللي فوق. بيوصلك من واتساب بعد ما تبعت
     رسالة التفعيل للرقم بتاع CallMeBot. */
  callmebotKey: '',

  /* رفع صور التحاليل: لو حطيت مفتاح imgbb (من api.imgbb.com) هيستخدمه.
     لو سايبه فاضي، بيرفع على Imgur من غير أي مفتاح ولا حساب. */
  imgbbKey: '',

  /* معرّف Imgur العام — مفيش حساب ومفيش مفتاح. لو Imgur وقف استقبال
     الرفع منه، غيّر الرقم ده أو حط imgbbKey فوق. */
  imgurClientId: '546c25a59c58ad7'
};

(function () {
  'use strict';

  var CLINIC = {
    openHour: 17,       /* ٥ مساءً */
    closeHour: 23,      /* ١١ مساءً */
    step: 30,           /* كل نص ساعة */
    days: 7,            /* أيام متاحة للحجز قدام */
    closedDay: 5,       /* الجمعة إجازة — 5 = الجمعة */
    maxImages: 10,
    maxSide: 1500,      /* أقصى طول للصورة بعد الضغط */
    quality: 0.72,
    storeKey: 'bshifa_bookings_v1'
  };

  var AR = '٠١٢٣٤٥٦٧٨٩';
  var DAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR.charAt(+d); }); }
  function $(id) { return document.getElementById(id); }

  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  var el = {
    form: $('bookForm'), dates: $('dates'), slots: $('slots'), slotNote: $('slotNote'),
    upGrid: $('upGrid'), upAdd: $('upAdd'), files: $('fFiles'), upCount: $('upCount'),
    err: $('formErr'), btn: $('submitBtn'), btnTxt: $('submitTxt'), btnIco: $('submitIco'),
    done: $('done'), doneNum: $('doneNum'), doneText: $('doneText'), doneSub: $('doneSub'),
    doneCode: $('doneCode'), doneNote: $('doneNote'), trialNote: document.querySelector('.trial-note'),
    again: $('againBtn'),
    name: $('fName'), age: $('fAge'), addr: $('fAddr'), phone: $('fPhone'),
    allergy: $('fAllergy'), meds: $('fMeds'), chronic: $('fChronic'), labs: $('fLabs'),
    service: $('fService'), sendWa: $('sendWa')
  };

  var state = { day: null, slot: null, images: [], busy: false, skipImages: false, taken: null, takenErr: false,
                cache: {}, seq: 0, canUpload: !!(CONFIG.allowUploads && (CONFIG.imgbbKey || CONFIG.imgurClientId)) };

  /* ---------- تواريخ وأوقات ---------- */

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function sameDay(a, b) { return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate(); }
  function dayShort(d) { return ar(d.getDate()) + '/' + ar(d.getMonth() + 1); }

  function fmtTime(h, m) {
    var hh = h % 12; if (hh === 0) hh = 12;
    return ar(hh) + ':' + (m < 10 ? '٠' + ar(m) : ar(m)) + ' م';
  }

  function dayLabelFor(i, d) {
    if (i === 0) return 'النهاردة';
    if (i === 1) return 'بكرة';
    return DAYS[d.getDay()];
  }

  function labelForDay(d) {
    var today = startOfDay(new Date());
    var diff = Math.round((d - today) / 86400000);
    if (diff === 0) return 'النهاردة';
    if (diff === 1) return 'بكرة';
    return DAYS[d.getDay()];
  }

  /* ---------- اليوم والمواعيد ---------- */

  function isClosed(d) { return d.getDay() === CLINIC.closedDay; }

  /* أيام الفتح الجاية — بنشيل يوم الإجازة من القايمة خالص */
  function openDays(count) {
    var today = startOfDay(new Date());
    var out = [];
    for (var i = 0; i < count + 3 && out.length < count; i++) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      if (!isClosed(d)) out.push(d);
    }
    return out;
  }

  function buildDates() {
    var days = openDays(CLINIC.days);
    var frag = document.createDocumentFragment();
    el.dates.innerHTML = '';
    for (var i = 0; i < days.length; i++) {
      var d = days[i];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'date-chip';
      b.setAttribute('aria-pressed', sameDay(d, state.day) ? 'true' : 'false');
      b.innerHTML = '<span>' + labelForDay(d) + '</span><small>' + dayShort(d) + '</small>';
      b.addEventListener('click', pickDate(d));
      frag.appendChild(b);
    }
    el.dates.appendChild(frag);
  }

  function pickDate(d) {
    return function () {
      state.day = d;
      state.slot = null;
      var k = dayKey(d);
      if (state.cache[k]) {
        /* عندنا نتيجة محفوظة لليوم ده — بتظهر فورًا وبعدين بتتحدث في الخلفية */
        state.taken = state.cache[k];
        state.takenErr = false;
        buildDates();
        buildSlots();
        loadTaken(true);
      } else {
        state.taken = null;
        state.takenErr = false;
        buildDates();
        buildSlots();
        loadTaken(false);
      }
    };
  }

  function buildSlots() {
    var now = new Date();
    var isToday = sameDay(state.day, now);

    /* لسه بنجيب مواعيد اليوم ده: منعرضش أي ميعاد قبل ما نعرف المحجوز */
    if (state.taken === null) {
      el.slots.innerHTML = '';
      el.slotNote.innerHTML = state.takenErr
        ? 'مش قادر أجيب المواعيد دلوقتي — <button type="button" class="slot-retry">جرّب تاني</button>'
        : 'بيتم تحميل المواعيد المتاحة…';
      var rb = el.slots.parentNode.querySelector('.slot-retry');
      if (state.takenErr && rb) rb.addEventListener('click', function () { state.takenErr = false; buildSlots(); loadTaken(false); });
      return;
    }

    if (isClosed(state.day)) {
      el.slots.innerHTML = '';
      el.slotNote.textContent = 'الجمعة إجازة — العيادة مقفولة. اختار يوم تاني.';
      return;
    }
    var nowMin = now.getHours() * 60 + now.getMinutes() + 10;
    var frag = document.createDocumentFragment();
    var open = 0;

    el.slots.innerHTML = '';

    for (var m = CLINIC.openHour * 60; m <= CLINIC.closeHour * 60; m += CLINIC.step) {
      /* الميعاد المحجوز بيختفي من القايمة خالص */
      if (state.taken[m]) continue;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot';
      b.textContent = fmtTime(Math.floor(m / 60), m % 60);
      if (isToday && m <= nowMin) {
        b.disabled = true;
      } else {
        open++;
      }
      b.setAttribute('aria-pressed', state.slot === m ? 'true' : 'false');
      b.addEventListener('click', pickSlot(m));
      frag.appendChild(b);
    }
    el.slots.appendChild(frag);

    if (!open) {
      el.slotNote.textContent = 'مفيش مواعيد فاضلة ' + (isToday ? 'النهاردة' : 'في اليوم ده') + ' — اختار يوم تاني.';
    } else {
      el.slotNote.textContent = 'العيادة شغالة يوميًا من ٥ لـ ١١ مساءً — المواعيد كل نص ساعة.';
    }
  }

  function pickSlot(m) {
    return function () {
      state.slot = m;
      var chips = el.slots.querySelectorAll('.slot');
      for (var i = 0; i < chips.length; i++) chips[i].setAttribute('aria-pressed', 'false');
      this.setAttribute('aria-pressed', 'true');
    };
  }

  /* ---------- الصور ---------- */

  function renderThumbs() {
    var olds = el.upGrid.querySelectorAll('.thumb');
    for (var i = 0; i < olds.length; i++) olds[i].parentNode.removeChild(olds[i]);

    state.images.forEach(function (item) {
      var box = document.createElement('div');
      box.className = 'thumb';
      var img = document.createElement('img');
      img.src = item.preview;
      img.alt = 'صورة تحاليل';
      var del = document.createElement('button');
      del.type = 'button';
      del.setAttribute('aria-label', 'شيل الصورة');
      del.textContent = '×';
      del.addEventListener('click', function () {
        var at = state.images.indexOf(item);
        if (at > -1) state.images.splice(at, 1);
        try { URL.revokeObjectURL(item.preview); } catch (e) {}
        renderThumbs();
      });
      box.appendChild(img);
      box.appendChild(del);
      el.upGrid.insertBefore(box, el.upAdd);
    });

    el.upAdd.classList.toggle('off', !state.canUpload || state.images.length >= CLINIC.maxImages);
    el.upCount.textContent = state.images.length
      ? ar(state.images.length) + ' من ' + ar(CLINIC.maxImages) + ' صور'
      : (state.canUpload ? '' : 'رفع الصور مش متاح دلوقتي — تقدر تحجز عادي من غير صور.');
  }

  function addFiles(list) {
    var room = CLINIC.maxImages - state.images.length;
    var files = [].slice.call(list || []);
    var added = 0;
    for (var i = 0; i < files.length && added < room; i++) {
      var f = files[i];
      if (!/^image\//.test(f.type)) continue;
      state.images.push({ file: f, preview: URL.createObjectURL(f) });
      added++;
    }
    if (files.length > room) {
      showErr('أقصى عدد صور ' + ar(CLINIC.maxImages) + ' — خدنا أول ' + ar(room) + '.');
    }
    renderThumbs();
  }

  function compress(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var scale = Math.min(1, CLINIC.maxSide / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var c = document.createElement('canvas');
          c.width = cw; c.height = ch;
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          URL.revokeObjectURL(url);
          c.toBlob(function (blob) {
            if (blob) resolve(blob); else reject(new Error('compress'));
          }, 'image/jpeg', CLINIC.quality);
        } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('read')); };
      img.src = url;
    });
  }

  function uploadImgbb(blob) {
    var fd = new FormData();
    fd.append('image', blob, 'lab.jpg');
    return fetch('https://api.imgbb.com/1/upload?key=' + encodeURIComponent(CONFIG.imgbbKey), {
      method: 'POST', body: fd
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.data && j.data.url) return j.data.url;
      if (j && j.data && j.data.display_url) return j.data.display_url;
      throw new Error('imgbb');
    });
  }

  function uploadImgur(blob) {
    var fd = new FormData();
    fd.append('image', blob, 'lab.jpg');
    return fetch('https://api.imgur.com/3/image', {
      method: 'POST',
      headers: { Authorization: 'Client-ID ' + CONFIG.imgurClientId },
      body: fd
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.success && j.data && j.data.link) return j.data.link;
      throw new Error('imgur');
    });
  }

  function uploadOne(blob) {
    var tries = 0;
    function attempt() {
      var run = CONFIG.imgbbKey ? uploadImgbb : uploadImgur;
      return run(blob).catch(function (e) {
        if (++tries >= 2) throw e;
        return new Promise(function (res) { setTimeout(res, 900); }).then(attempt);
      });
    }
    return attempt();
  }

  function uploadAll() {
    var list = state.images.slice();
    var urls = [];
    var i = 0;
    function next() {
      if (i >= list.length) return Promise.resolve(urls);
      el.upCount.textContent = 'بترفع الصور ' + ar(i + 1) + ' من ' + ar(list.length) + '…';
      return compress(list[i].file).then(uploadOne).then(function (u) {
        urls.push(u);
        i++;
        return next();
      });
    }
    return next();
  }

  /* ---------- البيانات ---------- */

  function val(node) { return (node.value || '').replace(/\s+/g, ' ').trim(); }

  function cleanPhone(v) {
    var d = (v || '').replace(/[^\d]/g, '');
    if (d.indexOf('0020') === 0) d = d.slice(4);
    else if (d.indexOf('20') === 0 && d.length === 12) d = d.slice(2);
    if (d.length === 10 && d.charAt(0) === '1') d = '0' + d;
    return d;
  }

  function readForm() {
    return {
      name: val(el.name),
      age: val(el.age),
      address: val(el.addr),
      phone: val(el.phone),
      phoneClean: cleanPhone(val(el.phone)),
      allergy: val(el.allergy),
      meds: val(el.meds),
      chronic: val(el.chronic),
      labs: val(el.labs),
      service: val(el.service)
    };
  }

  function markBad(node, bad) {
    var f = node.closest ? node.closest('.field') : null;
    if (f) f.classList.toggle('bad', !!bad);
  }

  function validate(d) {
    markBad(el.name, false); markBad(el.age, false); markBad(el.addr, false); markBad(el.phone, false);
    var words = d.name.split(/\s+/).filter(Boolean).length;
    if (words < 4) { markBad(el.name, true); return { msg: 'اكتب الاسم رباعي — أربع كلمات على الأقل.', focus: el.name }; }
    var age = parseInt(d.age, 10);
    if (!age || age < 1 || age > 120) { markBad(el.age, true); return { msg: 'اكتب السن بالأرقام.', focus: el.age }; }
    if (d.address.length < 5) { markBad(el.addr, true); return { msg: 'اكتب العنوان بالتفصيل.', focus: el.addr }; }
    if (!/^01[0125]\d{8}$/.test(d.phoneClean)) { markBad(el.phone, true); return { msg: 'رقم التليفون مش مظبوط — اكتبه ١١ رقم، زي 01012345678.', focus: el.phone }; }
    if (!d.service) { return { msg: 'اختار الخدمة المطلوبة.', focus: el.service }; }
    if (state.slot === null) { return { msg: 'اختار ميعاد من المواعيد المتاحة.', focus: null }; }
    return null;
  }

  /* ---------- رقم الحجز ---------- */

  function nextNumber(key) {
    var store = {};
    try { store = JSON.parse(localStorage.getItem(CLINIC.storeKey) || '{}') || {}; } catch (e) { store = {}; }
    var n = (parseInt(store[key], 10) || 0) + 1;
    store[key] = n;
    try { localStorage.setItem(CLINIC.storeKey, JSON.stringify(store)); } catch (e) {}
    return n;
  }

  /* ---------- رسالة واتساب ---------- */

  function buildMessage(rec, d, urls) {
    var L = [];
    L.push('حجز جديد — عيادة د. هشام أحمد');
    if (rec.code) L.push('كود الحجز: ' + rec.code + ' (رقم ' + ar(rec.num) + ')');
    else L.push('رقم الحجز: ' + rec.num);
    L.push('الميعاد: ' + rec.dayLabel + ' ' + rec.dayShort + ' — ' + rec.timeLabel);
    L.push('الخدمة: ' + (d.service || 'مش محددة'));
    L.push('الاسم: ' + d.name);
    L.push('السن: ' + d.age);
    L.push('التليفون: ' + d.phoneClean);
    L.push('العنوان: ' + d.address);
    L.push('عميل أول مرة: ' + (rec.isNew === true ? 'أيوه' : rec.isNew === false ? 'لأ (حجز قبل كده)' : 'مش معروف'));
    if (d.allergy) L.push('حساسية: ' + d.allergy);
    if (d.meds) L.push('أدوية: ' + d.meds);
    if (d.chronic) L.push('أمراض مزمنة: ' + d.chronic);
    if (d.labs) L.push('تحاليل سابقة: ' + d.labs);
    if (urls && urls.length) {
      L.push('صور (' + urls.length + '):');
      for (var i = 0; i < urls.length; i++) L.push((i + 1) + ') ' + urls[i]);
    } else {
      L.push('صور: مفيش');
    }
    return L.join('\n');
  }

  function ping(url) {
    try { var i = new Image(); i.src = url; } catch (e) {}
  }

  function sendWhatsApp(text) {
    if (!CONFIG.clinicPhone || !CONFIG.callmebotKey) return;
    var url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(CONFIG.clinicPhone) +
              '&text=' + encodeURIComponent(text) +
              '&apikey=' + encodeURIComponent(CONFIG.callmebotKey);
    try {
      fetch(url, { mode: 'no-cors', cache: 'no-store', keepalive: true })
        .catch(function () { ping(url); });
    } catch (e) {
      ping(url);
    }
  }

  /* ---------- الشاشة ---------- */

  function showErr(html) {
    el.err.innerHTML = html;
    el.err.hidden = false;
  }
  function hideErr() {
    el.err.hidden = true;
    el.err.innerHTML = '';
  }

  function setBusy(on) {
    el.btn.disabled = !!on;
    el.btn.classList.toggle('busy', !!on);
    el.btnTxt.textContent = on ? 'بنجهّز حجزك…' : 'احجز';
  }

  function countTo(node, target) {
    if (reduce) { node.textContent = ar(target); return; }
    var dur = 700, t0 = 0;
    function step(ts) {
      if (!t0) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = ar(Math.max(1, Math.round(target * eased)));
      if (p < 1) window.requestAnimationFrame(step);
      else node.textContent = ar(target);
    }
    window.requestAnimationFrame(step);
  }

  function showDone(rec) {
    el.form.hidden = true;
    el.done.hidden = false;
    el.doneNum.textContent = '٠';
    el.doneText.textContent = 'رقمك ' + ar(rec.num) + ' — تعالى ' + rec.timeLabel;
    el.doneSub.textContent = rec.dayLabel + ' ' + rec.dayShort;
    if (el.doneCode) {
      if (rec.code) {
        el.doneCode.textContent = 'كود الحجز ' + rec.code;
        el.doneCode.hidden = false;
      } else {
        el.doneCode.textContent = '';
        el.doneCode.hidden = true;
      }
    }
    if (el.doneNote) {
      el.doneNote.textContent = rec.server
        ? 'صوّر الشاشة دي. أي تغيير هنكلمك عليه على ' + rec.phone + '.'
        : 'صوّر الشاشة دي، أو خد رقمك معاك.';
    }
    countTo(el.doneNum, rec.num);
    /* نودّي المريض على كارت التأكيد نفسه — الرقم والكود لازم يبانوا على طول */
    try { el.done.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); }
    catch (e) { try { window.scrollTo(0, 0); } catch (e2) {} }
  }

  function resetAll() {
    el.form.reset();
    state.slot = null;
    state.images = [];
    state.skipImages = false;
    renderThumbs();
    el.form.hidden = false;
    el.done.hidden = true;
    hideErr();
    setBusy(false);
    state.day = openDays(1)[0] || startOfDay(new Date());
    state.taken = null;
    buildDates();
    buildSlots();
    loadTaken();
    markBad(el.name, false); markBad(el.age, false); markBad(el.addr, false); markBad(el.phone, false);
    try { window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ---------- الحجز ---------- */

  function submit() {
    if (state.busy) return;
    var d = readForm();
    var problem = validate(d);
    if (problem) {
      showErr(problem.msg);
      if (problem.focus) {
        try { problem.focus.focus(); problem.focus.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); } catch (e) {}
      } else {
        try { el.slots.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); } catch (e) {}
      }
      return;
    }
    hideErr();
    state.busy = true;
    setBusy(true);

    var jobs = (state.skipImages || !state.images.length) ? Promise.resolve([]) : uploadAll();

    jobs.then(function (urls) {
      sendWith(d, urls);
    }, function () {
      state.busy = false;
      setBusy(false);
      showErr('مش قادرين نرفع الصور دلوقتي — يا إما تجرّب تاني، يا إما تكمل من غير صور. ' +
              '<button type="button" id="skipBtn">كمّل من غير صور</button>');
      var skip = $('skipBtn');
      if (skip) skip.addEventListener('click', function () { state.skipImages = true; submit(); });
    });
  }

  /* ---------- السيرفر (Apps Script) ---------- */

  function toMin(v) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(v || ''));
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  /* بيسأل السيرفر عن المواعيد المحجوزة في اليوم المختار ويشيلها من القايمة */
  function loadTaken(background) {
    var url = apiUrl();
    if (!url) { state.taken = state.taken || {}; buildSlots(); return; }
    var key = dayKey(state.day);
    var day = state.day;
    var my = ++state.seq;
    jsonp(url + (url.indexOf('?') > -1 ? '&' : '?') + 'date=' + encodeURIComponent(key), 9000).then(function (res) {
      if (my !== state.seq) return;            /* رد قديم — آخر يوم اتختار هو اللي يظهر */
      if (!sameDay(day, state.day)) return;
      var map = {};
      if (res && res.ok && res.taken) {
        for (var i = 0; i < res.taken.length; i++) {
          var m = toMin(res.taken[i]);
          if (m !== null) map[m] = 1;
        }
      }
      state.cache[key] = map;
      state.taken = map;
      state.takenErr = false;
      buildSlots();
    }, function () {
      if (my !== state.seq) return;
      if (state.cache[key]) {
        /* النت قاطع — بنفضل نعرض آخر نسخة محفوظة لليوم ده */
        state.taken = state.cache[key];
        state.takenErr = true;
        buildSlots();
      } else {
        state.taken = null;
        state.takenErr = true;
        buildSlots();
      }
    });
  }

  function apiUrl() {
    var c = window.CLINIC_API || {};
    return String(c.bookingUrl || '').trim();
  }

  var ERR_TEXT = {
    bad_name: 'اكتب اسمك بالكامل.',
    bad_age: 'اكتب السن بالأرقام.',
    bad_address: 'اكتب العنوان بالتفصيل.',
    bad_phone: 'رقم التليفون مش مظبوط — اكتبه ١١ رقم.',
    bad_service: 'اختار الخدمة المطلوبة.',
    bad_date: 'اليوم اللي اخترته مش متاح — اختار يوم تاني.',
    closed_day: 'الجمعة إجازة — العيادة مقفولة. اختار يوم تاني.',
    bad_slot: 'الميعاد اللي اخترته مش متاح — اختار ميعاد تاني.',
    busy: 'السيرفر مشغول دلوقتي — جرّب تاني بعد لحظة.'
  };

  function makeClientId() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function baseRec() {
    return {
      timeLabel: fmtTime(Math.floor(state.slot / 60), state.slot % 60),
      dayLabel: labelForDay(state.day),
      dayShort: dayShort(state.day),
      dateKey: dayKey(state.day)
    };
  }

  function payload(d, urls, clientId) {
    var hh = Math.floor(state.slot / 60), mm = state.slot % 60;
    return {
      name: d.name, age: d.age, address: d.address, phone: d.phoneClean,
      service: d.service, allergy: d.allergy, meds: d.meds, chronic: d.chronic, labs: d.labs,
      date: dayKey(state.day),
      slot: (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm,
      dayLabel: labelForDay(state.day),
      images: urls || [],
      clientId: clientId
    };
  }

  function finish(rec, d, urls) {
    if (rec.server && state.slot !== null) {
      if (!state.taken) state.taken = {};
      state.taken[state.slot] = 1;
      state.cache[dayKey(state.day)] = state.taken;
    }
    rec.urls = urls;
    rec.message = buildMessage(rec, d, urls);
    state.busy = false;
    setBusy(false);
    showDone(rec);
    sendWhatsApp(rec.message);
    if (el.sendWa) {
      el.sendWa.href = 'https://wa.me/' + CONFIG.clinicPhone + '?text=' + encodeURIComponent(rec.message);
    }
    try { if (window.ClinicStats) window.ClinicStats.bump(); } catch (e) {}
  }

  function sendWith(d, urls) {
    var url = apiUrl();
    var rec = baseRec();
    rec.phone = d.phoneClean;

    /* مفيش سيرفر متظبط: نفس الطريقة القديمة — رقم على الجهاز + رسالة واتساب */
    if (!url) {
      rec.num = nextNumber(rec.dateKey);
      finish(rec, d, urls);
      return;
    }

    state.busy = true;
    setBusy(true);
    var clientId = makeClientId();
    var sent = payload(d, urls, clientId);

    postBooking(url, sent).then(function (res) {
      if (res && res.ok) {
        useServer(rec, res);
        finish(rec, d, urls);
        return;
      }
      if (res && res.error === 'slot_taken') { slotTaken(); return; }
      if (res && res.error) { serverFail(rec, d, urls, res.error); return; }
      recover(rec, d, urls, url, clientId);
    }, function () {
      recover(rec, d, urls, url, clientId);
    });
  }

  function useServer(rec, res) {
    rec.num = parseInt(res.num, 10) || 1;
    rec.code = res.code || '';
    rec.isNew = (res.isNew === true || res.isNew === false) ? res.isNew : null;
    rec.server = true;
  }

  /* الرد ممكن يضيع (نت قطع أو المتصفح منع القراءة) والحجز يكون اتسجل.
     بنسأل السيرفر بنفس المعرّف بدل ما نعمل حجز مكرر. */
  function recover(rec, d, urls, url, clientId) {
    lookup(url, clientId, [0, 2500, 6000]).then(function (res) {
      if (res && res.ok) {
        useServer(rec, res);
        finish(rec, d, urls);
      } else {
        serverFail(rec, d, urls, 'net');
      }
    }, function () {
      serverFail(rec, d, urls, 'net');
    });
  }

  function postBooking(url, data) {
    var opts = {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(data)
    };
    var ctrl = null, timer = null;
    try {
      ctrl = new AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 20000);
    } catch (e) {}
    return fetch(url, opts).then(function (r) {
      clearTimeout(timer);
      return r.json();
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function jsonp(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var name = 'bshifaCb' + Math.random().toString(36).slice(2, 9);
      var s = document.createElement('script');
      var settled = false;
      function cleanup() {
        try { delete window[name]; } catch (e) { window[name] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      }
      window[name] = function (data) { settled = true; cleanup(); resolve(data); };
      s.src = url + (url.indexOf('?') > -1 ? '&' : '?') + 'jsonp=' + name;
      s.onerror = function () { if (!settled) { cleanup(); reject(new Error('jsonp')); } };
      setTimeout(function () { if (!settled) { cleanup(); reject(new Error('timeout')); } }, timeoutMs || 9000);
      document.head.appendChild(s);
    });
  }

  function lookup(url, clientId, waits) {
    var i = 0;
    function attempt() {
      var wait = waits[i++] || 0;
      return new Promise(function (res) { setTimeout(res, wait); }).then(function () {
        return jsonp(url + (url.indexOf('?') > -1 ? '&' : '?') + 'id=' + encodeURIComponent(clientId), 9000);
      }).then(function (j) {
        if (j && j.ok) return j;
        if (i < waits.length) return attempt();
        return j || { ok: false };
      }, function (e) {
        if (i < waits.length) return attempt();
        throw e;
      });
    }
    return attempt();
  }

  function slotTaken() {
    var chips = el.slots.querySelectorAll('.slot');
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].getAttribute('aria-pressed') === 'true') {
        chips[i].disabled = true;
        chips[i].setAttribute('aria-pressed', 'false');
      }
    }
    state.slot = null;
    state.busy = false;
    setBusy(false);
    showErr('الميعاد ده اتحجز قبل ما تبعت — اختار ميعاد تاني من اللي فاضل.');
    try { el.slots.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); } catch (e) {}
  }

  function serverFail(rec, d, urls, why) {
    state.busy = false;
    setBusy(false);
    var head = ERR_TEXT[why] || 'مش قادرين نسجّل الحجز على السيرفر دلوقتي — يمكن النت قطع.';
    showErr(head + ' <button type="button" id="retryBtn">جرّب تاني</button>' +
            ' <button type="button" id="waBtn">ابعت الحجز على واتساب</button>');
    var retry = $('retryBtn'), wa = $('waBtn');
    if (retry) retry.addEventListener('click', function () { hideErr(); sendWith(d, urls); });
    if (wa) wa.addEventListener('click', function () {
      hideErr();
      var local = baseRec();
      local.phone = d.phoneClean;
      local.num = nextNumber(local.dateKey);
      finish(local, d, urls);
    });
  }

  /* ---------- ربط الأحداث ---------- */

  el.form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  el.again.addEventListener('click', resetAll);
  el.files.addEventListener('change', function () {
    addFiles(el.files.files);
    el.files.value = '';
  });

  if (el.trialNote && apiUrl()) el.trialNote.hidden = true;

  state.day = openDays(1)[0] || startOfDay(new Date());
  buildDates();
  buildSlots();
  loadTaken();
  renderThumbs();
})();

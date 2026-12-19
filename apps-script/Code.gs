/*************************************************************
 * بيت الشفاء — استقبال الحجوزات
 * Google Apps Script (Web App) + Google Sheet + إشعار تليجرام
 *
 * الإعداد مرة واحدة: شوف apps-script/README.md
 * المفاتيح بتتحط في Script properties — مش في الكود ده.
 *************************************************************/

/* ====== الإعداد ======
   الأفضل تحط القيم في: Project Settings → Script properties
     SHEET_ID          = معرّف الشيت
     TELEGRAM_TOKEN    = توكن البوت
     TELEGRAM_CHAT_ID  = آيدي الشات اللي هيوصله الإشعار
   اللي تحت ده بديل لو مش عايز تستخدم Script properties.
   سايبه فاضي عن قصد — مفيش أي مفتاح في الكود. */
var CFG = {
  SHEET_ID: '',
  TELEGRAM_TOKEN: '',
  TELEGRAM_CHAT_ID: '',

  TAB: 'الحجوزات',
  TZ: 'Africa/Cairo',
  OPEN_HOUR: 17,      /* ٥ مساءً */
  CLOSE_HOUR: 23,     /* ١١ مساءً */
  STEP_MIN: 30,       /* كل نص ساعة */
  DAYS_AHEAD: 30,     /* أقصى حد للحجز قدام */
  CLOSED_DAY: 5       /* الجمعة إجازة (0=الأحد … 5=الجمعة) */
};

/* أعمدة الحساب — بعد أعمدة الحجز، مش بتأثر على كود الكتابة */
var EXTRA = ['المبلغ', 'المدفوع', 'المتبقي', 'طريقة الدفع'];
var DEFAULT_FEE = 100;   /* سعر الكشف الافتراضي — بيتعدل من الشيت */
var SERVICES = ['كشف عام', 'متابعة سكر وضغط', 'الجهاز الهضمي والقولون والكبد', 'الزيارات المنزلية'];   /* سعر الكشف الافتراضي — بيتعدل من الشيت */

var HEADERS = ['التسجيل', 'كود الحجز', 'رقم اليوم', 'اليوم', 'التاريخ', 'الميعاد',
               'الخدمة', 'الاسم', 'السن', 'التليفون', 'العنوان', 'حساسية', 'أدوية',
               'أمراض مزمنة', 'تحاليل سابقة', 'صور', 'الحالة', 'إشعار تليجرام',
               'المعرّف', 'أول مرة'];

/* ===================== نقطة الدخول ===================== */

function doPost(e) {
  try {
    var out = handle_(parseBody_(e));
    return json_(out);
  } catch (err) {
    return json_({ ok: false, error: 'server', message: String(err) });
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.id) {
      var found = byId_(String(p.id));
      return out_(p, found ? okFrom_(found) : { ok: false, error: 'not_found' });
    }
    if (p.date) {
      return out_(p, { ok: true, date: String(p.date), taken: takenSlots_(String(p.date)) });
    }
    return out_(p, { ok: true, service: 'bayt-alshifa', time: now_() });
  } catch (err) {
    return out_(p, { ok: false, error: 'server', message: String(err) });
  }
}

/* ===================== الحجز ===================== */

function handle_(b) {
  var d = norm_(b);
  var bad = validate_(d);
  if (bad) return { ok: false, error: bad };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'busy' };

  try {
    var sh = getSheet_();
    var rows = readRows_(sh);

    /* نفس الطلب اتبعت مرتين؟ رجّع نفس الحجز بدل ما نعمل حجز جديد */
    if (d.clientId) {
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].clientId === d.clientId) return okFrom_(rows[i]);
      }
    }

    /* الميعاد محجوز؟ (بنقارن بالدقايق عشان صيغة الوقت في الشيت مش مضمونة) */
    for (var j = 0; j < rows.length; j++) {
      if (rows[j].date === d.date && sameSlot_(rows[j].slot, d.slot) && rows[j].status !== 'ملغي') {
        return { ok: false, error: 'slot_taken' };
      }
    }

    /* رقم اليوم اللي المريض بيشوفه = أكبر رقم في نفس التاريخ + ١ (بيتعاد كل يوم) */
    var num = 1;
    for (var k = 0; k < rows.length; k++) {
      if (rows[k].date === d.date && rows[k].num >= num) num = rows[k].num + 1;
    }

    /* أول مرة؟ (نفس التليفون حجز قبل كده ولا لأ) */
    var isNew = true;
    for (var m = 0; m < rows.length; m++) {
      if (rows[m].phone && rows[m].phone === d.phone) { isNew = false; break; }
    }

    /* كود الحجز = عدّاد مستمر ومش بيتكرر أبدًا حتى لو اتمسحت صفوف */
    var code = makeCode_(d.date, nextCode_());
    var notified = notify_(msg_(d, code, num, isNew));

    /* الأحدث فوق: بنحط الصف الجديد تحت العناوين مباشرة */
    if (sh.getLastRow() >= 1) sh.insertRowAfter(1);
    sh.getRange(2, HEADERS.length + 1, 1, EXTRA.length).setValues([[DEFAULT_FEE, '', '=IF(U2="","",U2-V2)', '']]);
    sh.getRange(2, 1, 1, HEADERS.length).setValues([[
      now_(), code, num, d.dayLabel, "'" + d.date, "'" + d.slot, d.service, d.name, d.age,
      "'" + d.phone, d.address, d.allergy, d.meds, d.chronic, d.labs,
      (d.images || []).join('\n'), 'مؤكد', notified ? 'اتبعت' : 'لأ',
      d.clientId, isNew ? 'أيوه' : 'لأ'
    ]]);

    /* الصف الجديد بيورث تنسيق العناوين (خط أبيض + نص) — بنرجّعه لتنسيق عادي */
    var rowRng = sh.getRange(2, 1, 1, HEADERS.length + EXTRA.length);
    rowRng.setFontColor('#1b2b2a').setFontWeight('normal').setVerticalAlignment('top');
    sh.getRange(2, HEADERS.length + 1, 1, 3).setNumberFormat('#,##0" ج.م"').setHorizontalAlignment('center');

    return { ok: true, code: code, num: num, isNew: isNew, date: d.date, slot: d.slot, notified: notified };
  } finally {
    lock.releaseLock();
  }
}

/* عدّاد كود الحجز — مستمر ومش بيتكرر أبدًا (Script properties: LAST_CODE) */
function nextCode_() {
  var props = PropertiesService.getScriptProperties();
  var cur = parseInt(props.getProperty('LAST_CODE'), 10);
  if (!cur || isNaN(cur)) {
    cur = 0;
    var rows = readRows_(getSheet_());
    for (var i = 0; i < rows.length; i++) {
      var m = /-(\d+)$/.exec(rows[i].code || '');
      if (m) { var n = parseInt(m[1], 10); if (n > cur) cur = n; }
    }
  }
  var next = cur + 1;
  props.setProperty('LAST_CODE', String(next));
  return next;
}

function norm_(b) {
  b = b || {};
  function s(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 200); }
  return {
    name: s(b.name, 80),
    age: s(b.age, 4),
    address: s(b.address, 300),
    phone: s(b.phone, 20).replace(/[^\d]/g, ''),
    allergy: s(b.allergy, 300),
    meds: s(b.meds, 300),
    chronic: s(b.chronic, 300),
    labs: s(b.labs, 300),
    service: s(b.service, 80),
    date: s(b.date, 10),
    slot: s(b.slot, 5),
    dayLabel: s(b.dayLabel, 20),
    clientId: s(b.clientId, 40),
    images: (b.images && b.images.length ? b.images : []).slice(0, 10).map(function (u) { return s(u, 400); })
  };
}

function validate_(d) {
  if (String(d.name).split(/\s+/).filter(Boolean).length < 4) return 'bad_name';
  var age = parseInt(d.age, 10);
  if (!age || age < 1 || age > 120) return 'bad_age';
  if (d.address.length < 5) return 'bad_address';
  if (!/^01[0125]\d{8}$/.test(d.phone)) return 'bad_phone';
  if (!d.service) return 'bad_service';
  if (SERVICES.indexOf(d.service) < 0) return 'bad_service';

  var when = parseDay_(d.date);
  if (!when) return 'bad_date';
  var today = parseDay_(Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'));
  var diff = Math.round((when.getTime() - today.getTime()) / 86400000);
  if (diff < 0 || diff > CFG.DAYS_AHEAD) return 'bad_date';
  if (when.getUTCDay() === CFG.CLOSED_DAY) return 'closed_day';

  var mins = slotMinutes_(d.slot);
  if (mins === null) return 'bad_slot';
  if (mins < CFG.OPEN_HOUR * 60 || mins > CFG.CLOSE_HOUR * 60) return 'bad_slot';
  if (mins % CFG.STEP_MIN !== 0) return 'bad_slot';
  return null;
}

function slotMinutes_(slot) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(slot || ''));
  if (!m) return null;
  var h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

function sameSlot_(a, b) {
  var ma = slotMinutes_(a), mb = slotMinutes_(b);
  if (ma !== null && mb !== null) return ma === mb;
  return String(a) === String(b);
}

function parseDay_(key) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}

function makeCode_(date, num) {
  var ymd = String(date).slice(2).replace(/-/g, '');
  var n = String(num);
  while (n.length < 3) n = '0' + n;
  return 'BS-' + ymd + '-' + n;
}

/* ===================== الشيت ===================== */

function getSheet_() {
  var id = prop_('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('مفيش SHEET_ID — حطه في Script properties أو في CFG فوق.');

  var sh = ss.getSheetByName(CFG.TAB);
  if (!sh) sh = ss.insertSheet(CFG.TAB);

  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0a6a66').setFontColor('#ffffff');
    sh.setColumnWidth(11, 220);
    sh.setColumnWidth(12, 140);
    sh.setColumnWidth(13, 140);
    sh.setColumnWidth(14, 140);
    sh.setColumnWidth(15, 140);
    formatSheet_(sh);
  }
  return sh;
}

function readRows_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  return vals.map(function (r) {
    return {
      when: r[0], code: String(r[1] || ''), num: parseInt(r[2], 10) || 0,
      dayLabel: String(r[3] || ''), date: asKey_(r[4]), slot: asSlot_(r[5]),
      service: String(r[6] || ''), name: String(r[7] || ''), age: r[8],
      phone: String(r[9] || '').replace(/[^\d]/g, ''), address: String(r[10] || ''),
      status: String(r[16] || ''), clientId: String(r[18] || ''),
      isNew: String(r[19] || '')
    };
  }).filter(function (r) { return r.code; });
}

function asKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, CFG.TZ, 'yyyy-MM-dd');
  var s = String(v || '').trim();
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : s;
}

function asSlot_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, CFG.TZ, 'HH:mm');
  var s = String(v || '').trim();
  var m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return s;
  var h = m[1]; if (h.length < 2) h = '0' + h;
  return h + ':' + m[2];
}

function takenSlots_(date) {
  return readRows_(getSheet_()).filter(function (r) {
    return r.date === date && r.status !== 'ملغي';
  }).map(function (r) { return r.slot; });
}

function byId_(id) {
  var rows = readRows_(getSheet_());
  for (var i = 0; i < rows.length; i++) if (rows[i].clientId === id) return rows[i];
  return null;
}

function okFrom_(r) {
  return {
    ok: true, code: r.code, num: r.num, date: r.date, slot: r.slot,
    isNew: r.isNew === 'أيوه' ? true : (r.isNew === 'لأ' ? false : null),
    again: true
  };
}

/* ===================== تليجرام ===================== */

function msg_(d, code, num, isNew) {
  var L = [];
  L.push('حجز جديد — بيت الشفاء');
  L.push('كود الحجز: ' + code + '  (رقم ' + num + ')');
  L.push('الميعاد: ' + (d.dayLabel ? d.dayLabel + ' ' : '') + d.date + ' — ' + d.slot);
  L.push('الخدمة: ' + d.service);
  L.push('الاسم: ' + d.name);
  L.push('السن: ' + d.age);
  L.push('التليفون: ' + d.phone);
  L.push('العنوان: ' + d.address);
  L.push('أول مرة: ' + (isNew ? 'أيوه' : 'لأ — حجز قبل كده'));
  if (d.allergy) L.push('حساسية: ' + d.allergy);
  if (d.meds) L.push('أدوية: ' + d.meds);
  if (d.chronic) L.push('أمراض مزمنة: ' + d.chronic);
  if (d.labs) L.push('تحاليل سابقة: ' + d.labs);
  if (d.images && d.images.length) {
    L.push('صور (' + d.images.length + '):');
    for (var i = 0; i < d.images.length; i++) L.push((i + 1) + ') ' + d.images[i]);
  }
  return L.join('\n');
}

/* مستقبلو الإشعارات: TELEGRAM_CHAT_IDS (مفصولين بفاصلة) وإلا TELEGRAM_CHAT_ID */
function chatList_() {
  var raw = prop_('TELEGRAM_CHAT_IDS') || prop_('TELEGRAM_CHAT_ID');
  return String(raw).split(/[,\s;]+/).filter(function (x) { return !!x; });
}

function notify_(text) {
  var token = prop_('TELEGRAM_TOKEN');
  var chats = chatList_();
  if (!token || !chats.length) return false;
  var okAny = false;
  for (var i = 0; i < chats.length; i++) {
    try {
      var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
        method: 'post',
        payload: { chat_id: chats[i], text: text, disable_web_page_preview: 'true' },
        muteHttpExceptions: true
      });
      if (res.getResponseCode() === 200) okAny = true;
    } catch (err) {}
  }
  return okAny;
}

/* عرض الرسايل الجديدة اللي وصلت للبوت — عشان ناخد chat id لأي حد داس Start */
function listChats() {
  var token = prop_('TELEGRAM_TOKEN');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates', { muteHttpExceptions: true });
  var txt = res.getContentText();
  Logger.log(txt);
  try {
    var j = JSON.parse(txt);
    var seen = {};
    (j.result || []).forEach(function (u) {
      var m = u.message || u.my_chat_member || u.edited_message;
      if (!m || !m.chat) return;
      seen[m.chat.id] = (m.chat.first_name || '') + ' ' + (m.chat.last_name || '') + ' @' + (m.chat.username || '') + ' | ' + m.chat.type;
    });
    Object.keys(seen).forEach(function (id) { Logger.log('CHAT ' + id + ' => ' + seen[id]); });
    Logger.log('الحاليين: ' + chatList_().join(', '));
  } catch (e) { Logger.log('parse error ' + e); }
  return txt;
}

/* يضيف كل اللي عملوا Start للبوت (محادثات فردية) لقائمة الإشعارات */
function addAllChats() {
  var token = prop_('TELEGRAM_TOKEN');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates', { muteHttpExceptions: true });
  var j = JSON.parse(res.getContentText());
  var cur = chatList_();
  (j.result || []).forEach(function (u) {
    var m = u.message || u.my_chat_member || u.edited_message;
    if (!m || !m.chat || m.chat.type !== 'private') return;
    var id = String(m.chat.id);
    if (cur.indexOf(id) < 0) cur.push(id);
  });
  PropertiesService.getScriptProperties().setProperty('TELEGRAM_CHAT_IDS', cur.join(','));
  Logger.log('بقوا: ' + cur.join(', '));
  return cur.join(',');
}

/* إضافة مستقبل جديد للقائمة من غير ما نلمس الموجود */
function addRecipient(id) {
  id = String(id || '').trim();
  if (!id) return 'مفيش id';
  var cur = chatList_();
  if (cur.indexOf(id) < 0) cur.push(id);
  PropertiesService.getScriptProperties().setProperty('TELEGRAM_CHAT_IDS', cur.join(','));
  Logger.log('بقوا: ' + cur.join(', '));
  return cur.join(',');
}

/* ===================== أدوات ===================== */

function prop_(k) {
  var v = '';
  try { v = PropertiesService.getScriptProperties().getProperty(k) || ''; } catch (e) {}
  v = String(v).trim();
  return v || String(CFG[k] || '').trim();
}

function now_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss'); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* رد يدعم JSONP كمان — عشان الصفحة تقدر تقرا الرد حتى لو المتصفح منع CORS */
function out_(p, obj) {
  var s = JSON.stringify(obj);
  if (p && p.jsonp && /^[A-Za-z_$][\w$]*$/.test(String(p.jsonp))) {
    return ContentService.createTextOutput(String(p.jsonp) + '(' + s + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_(obj);
}

function parseBody_(e) {
  var raw = (e && e.postData && e.postData.contents) || '';
  if (!raw) return (e && e.parameter) || {};
  try { return JSON.parse(raw); } catch (err) {}
  var out = {};
  String(raw).split('&').forEach(function (kv) {
    var i = kv.indexOf('=');
    if (i > 0) {
      out[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent((kv.slice(i + 1) || '').replace(/\+/g, ' '));
    }
  });
  return out;
}

/* ===================== تجربة ===================== */

/* شغّل دي مرة واحدة بعد ما تحط SHEET_ID — بتعمل التاب والعناوين */
function setup() {
  var sh = getSheet_();
  formatSheet_(sh);
  Logger.log('جاهز: ' + sh.getName() + ' — ' + sh.getParent().getUrl());
  return sh.getParent().getUrl();
}


/* ====== تاب «الملخص» — معادلات بتتحدث لوحدها ====== */
function buildSummary_() {
  var ss = getSheet_().getParent();
  var name = 'الملخص';
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name, 0);

  var R = "'" + CFG.TAB + "'";
  var last = 5000;
  var E = R + '!E2:E' + last;   /* التاريخ */
  var U = R + '!U2:U' + last;   /* المبلغ */
  var V = R + '!V2:V' + last;   /* المدفوع */
  var W = R + '!W2:W' + last;   /* المتبقي */

  var today = 'TEXT(TODAY(),"yyyy-mm-dd")';
  var month = 'TEXT(TODAY(),"yyyy-mm")';

  var rows = [
    ['ملخص الحسابات', ''],
    ['', ''],
    ['إجمالي النهاردة (المبلغ)', '=SUMPRODUCT(ARRAYFORMULA(IFERROR((TEXT(' + E + ',"yyyy-mm-dd")=' + today + ')*(' + U + '*1),0)))'],
    ['المحصّل النهاردة (المدفوع)', '=SUMPRODUCT(ARRAYFORMULA(IFERROR((TEXT(' + E + ',"yyyy-mm-dd")=' + today + ')*(' + V + '*1),0)))'],
    ['عدد الكشوف النهاردة', '=SUMPRODUCT(ARRAYFORMULA(IFERROR(--(TEXT(' + E + ',"yyyy-mm-dd")=' + today + '),0)))'],
    ['', ''],
    ['إجمالي الشهر (المبلغ)', '=SUMPRODUCT(ARRAYFORMULA(IFERROR((TEXT(' + E + ',"yyyy-mm")=' + month + ')*(' + U + '*1),0)))'],
    ['المحصّل الشهر (المدفوع)', '=SUMPRODUCT(ARRAYFORMULA(IFERROR((TEXT(' + E + ',"yyyy-mm")=' + month + ')*(' + V + '*1),0)))'],
    ['عدد كشوف الشهر', '=SUMPRODUCT(ARRAYFORMULA(IFERROR(--(TEXT(' + E + ',"yyyy-mm")=' + month + '),0)))'],
    ['', ''],
    ['إجمالي المتبقي على المرضى', '=SUMPRODUCT(ARRAYFORMULA(IFERROR(' + W + '*1,0)))'],
    ['عدد المرضى اللي عليهم متبقي', '=SUMPRODUCT(ARRAYFORMULA(IFERROR(--(' + W + '*1>0),0)))'],
    ['', ''],
    ['آخر تحديث', '=NOW()']
  ];

  sh.clear();
  sh.getRange(1, 1, rows.length, 2).setValues(rows);

  sh.getRange('A1:B1').merge().setFontSize(18).setFontWeight('bold')
    .setBackground('#0a6a66').setFontColor('#ffffff')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(1, 46);

  sh.getRange('A3:A12').setFontWeight('bold').setFontColor('#054a48');
  sh.getRange('B3:B4').setNumberFormat('#,##0" ج.م"').setFontWeight('bold');
  sh.getRange('B5').setNumberFormat('0');
  sh.getRange('B7:B8').setNumberFormat('#,##0" ج.م"').setFontWeight('bold');
  sh.getRange('B9').setNumberFormat('0');
  sh.getRange('B11').setNumberFormat('#,##0" ج.م"').setFontWeight('bold');
  sh.getRange('B12').setNumberFormat('0');
  sh.getRange('B14').setNumberFormat('yyyy-mm-dd hh:mm');
  sh.setColumnWidth(1, 240);
  sh.setColumnWidth(2, 160);
  sh.setFrozenRows(1);
  return sh;
}

/* تشخيص: بيطبع المعادلات وقيمها في سجل التنفيذ */
function diagSummary() {
  var sum = getSheet_().getParent().getSheetByName('الملخص');
  var sh = getSheet_();
  Logger.log('E2=' + sh.getRange('E2').getDisplayValue() + ' | U2=' + sh.getRange('U2').getValue() + ' | W2=' + sh.getRange('W2').getValue());
  ['B3', 'B4', 'B5', 'B7', 'B8', 'B9', 'B11', 'B12'].forEach(function (a) {
    Logger.log(a + ' : ' + sum.getRange(a).getFormula() + '  =>  ' + sum.getRange(a).getDisplayValue());
  });
  Logger.log('lastRow=' + sh.getLastRow() + ' rows=' + JSON.stringify(readRows_(sh).map(function (r) { return r.code + '|' + r.name + '|' + r.date + '|' + r.slot + '|num=' + r.num; })));
  Logger.log('LAST_NUM=' + PropertiesService.getScriptProperties().getProperty('LAST_NUM'));
}

/* مسح حجز بالكود (للمسح اليدوي من المحرر) */
function deleteRowByCode(code) {
  var sh = getSheet_();
  var rows = readRows_(sh);
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].code === code) {
      sh.deleteRow(i + 2);
      Logger.log('اتمسح: ' + code + ' (' + rows[i].name + ' — ' + rows[i].date + ' ' + rows[i].slot + ') من الصف ' + (i + 2));
      buildSummary_();
      return true;
    }
  }
  Logger.log('مش لاقي: ' + code);
  return false;
}

/* تنضيف الحجوزات التجريبية اللي اتعملت وقت التجربة (بمسحها بالكود) */
function cleanTestBookings() {
  ['BS-261219-001', 'BS-261219-002'].forEach(function (c) { deleteRowByCode(c); });
  PropertiesService.getScriptProperties().deleteProperty('LAST_NUM');
  diagSummary();
}

/* ترتيب الشيت: عناوين واضحة، تجميد، عرض أعمدة، فلتر، وتلوين الصفوف */
function formatSheet_(sh) {
  var cols = HEADERS.length + EXTRA.length;
  var rows = Math.max(sh.getLastRow(), 2);

  /* عناوين أعمدة الحساب */
  sh.getRange(1, HEADERS.length + 1, 1, EXTRA.length).setValues([EXTRA]);

  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, cols)
    .setFontWeight('bold').setFontColor('#ffffff').setBackground('#0a6a66')
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setRowHeight(1, 38);

  var widths = [150, 130, 80, 90, 100, 90, 120, 150, 60, 120, 240, 140, 140, 140, 140, 180, 90, 110, 150, 80, 110, 110, 110, 140];
  for (var i = 0; i < cols; i++) {
    sh.setColumnWidth(i + 1, widths[i] || 120);
  }

  /* تنسيق فلوس للعواميد المبلغ/المدفوع/المتبقي */
  var moneyRows = Math.max(sh.getLastRow() - 1, 1);
  sh.getRange(2, HEADERS.length + 1, moneyRows, 3)
    .setNumberFormat('#,##0" ج.م"')
    .setHorizontalAlignment('center');
  sh.getRange(2, HEADERS.length + 4, moneyRows, 1).setHorizontalAlignment('center');

  buildSummary_();

  sh.getRange(1, 1, rows, cols)
    .setVerticalAlignment('top')
    .setBorder(true, true, true, true, true, true, '#d8e6e4', SpreadsheetApp.BorderStyle.SOLID);

  try {
    var old = sh.getFilter();
    if (old) old.remove();
  } catch (e) {}
  try {
    sh.getRange(1, 1, Math.max(sh.getLastRow(), 2), cols).createFilter();
  } catch (e) {}

  try {
    var bandings = sh.getBandings();
    for (var b = 0; b < bandings.length; b++) bandings[b].remove();
    sh.getRange(1, 1, Math.max(sh.getLastRow(), 2), cols)
      .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  } catch (e) {}

  return sh;
}

/* تجربة الإشعار: شغّل دي وشوف رسالة في تليجرام */
function testTelegram() {
  var ok = notify_('تجربة — بيت الشفاء\nلو الرسالة دي وصلتك، الإشعارات شغالة.');
  Logger.log(ok ? 'وصلت' : 'مش راضية تبعت — راجع TELEGRAM_TOKEN و TELEGRAM_CHAT_ID');
  return ok;
}

/* تجربة حجز كامل من غير الصفحة */
function testBooking() {
  var d = Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd');
  var out = handle_({
    name: 'تجربة تجربة', age: '30', address: 'عنوان تجربة رقم ١', phone: '01012345678',
    service: 'كشف', date: d, slot: '19:00', dayLabel: 'النهاردة',
    allergy: '', meds: '', chronic: '', labs: '', clientId: 'test-' + Date.now(), images: []
  });
  Logger.log(JSON.stringify(out));
  return out;
}

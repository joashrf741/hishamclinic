/* إعدادات العدّاد الحقيقي لعدد الحجوزات.
   فاضي = مفيش عدّاد، وسكشن «عدد الحجوزات» مش بيظهر خالص (مفيش رقم وهمي).

   اختار واحد:

   (أ) Google Apps Script + Google Sheet
       window.CLINIC_API = { type: 'gas', url: 'https://script.google.com/macros/s/XXXX/exec' };

   (ب) Firebase Realtime Database (خطة مجانية)
       window.CLINIC_API = { type: 'firebase', db: 'https://xxxx-default-rtdb.firebaseio.com' };
*/
window.CLINIC_API = {
  type: '', url: '', db: '',

  /* لينك الـ Web App بتاع Google Apps Script (بينتهي بـ /exec).
     فاضي = الحجز شغال بالطريقة القديمة (رقم على الجهاز + رسالة واتساب).
     مليان = الحجز بيتسجل على السيرفر، والمريض بياخد رقم حجز حقيقي.
     الخطوات كلها في apps-script/README.md */
  bookingUrl: 'https://script.google.com/macros/s/AKfycby81pA_ZIbDCT5gRqnMKFB7fNTHBZV__v6AB8MPV2T0uDQQ6VCNI0YZXxweMCnza8sQaw/exec'
};

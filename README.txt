# BOUSSAD MARKETPLACE DZ

ملفات مشروع المتجر الجديد المستقل. لا يرتبط هذا المشروع بـ CIDIA.

## الملفات
- `index.html`: واجهة المتجر ولوحة الإدارة.
- `firebase-config.js`: إعدادات Firebase وموضع UID المدير.
- `firestore.rules`: قواعد قاعدة بيانات Firestore.
- `storage.rules`: قواعد تخزين صور المنتجات والشعار.
- `README.txt`: هذا الدليل.

## قبل التشغيل
1. في Firebase Console افتح Authentication > Sign-in method، وفعّل Google.
2. من Authentication > Settings > Authorized domains أضف نطاق موقعك بعد نشره.
3. افتح Firestore Database وأنشئ قاعدة البيانات إن لم تكن موجودة.
4. افتح Storage وأنشئ مساحة التخزين إن لم تكن موجودة.
5. ارفع `index.html` و`firebase-config.js` إلى جذر مستودع GitHub نفسه.
6. سجّل الدخول إلى الموقع عبر زر «دخول الإدارة» باستخدام حساب Google المقصود.
7. في Firebase > Authentication > Users انسخ UID لهذا الحساب.
8. استبدل `PUT_ADMIN_UID_HERE` في كل من `firebase-config.js` و`firestore.rules` و`storage.rules` بالـ UID الحقيقي نفسه.
9. انشر قواعد `firestore.rules` من Firestore > Rules، وقواعد `storage.rules` من Storage > Rules.
10. أعد نشر ملفات الموقع.

## ملاحظات مهمة
- لا تستخدم قواعد `allow read, write: if true` في الإنتاج.
- قيمة `apiKey` الظاهرة في إعدادات تطبيق الويب ليست مفتاح Service Account. لا تضع مفاتيح Service Account أو كلمات مرور في ملفات الموقع.
- بعد استبدال UID ونشر القواعد، يستطيع المدير إدارة المنتجات ورفع الشعار وقراءة الطلبات.
- الطلبات لا تُقرأ إلا من حساب المدير. يمكن للزائر إرسال طلب دون إنشاء حساب.
- هذا إصدار تأسيسي عملي؛ يلزم اختبار الطلبات والصلاحيات على الموقع المنشور قبل استقبال زبائن حقيقيين.

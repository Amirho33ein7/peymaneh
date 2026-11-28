# پیمانه — پایهٔ امن برای همگام‌سازی ابری Firebase

> این پوشه عمداً شامل مستندات، قوانین امنیتی و ابزار تست مستقل است. تا زمان ساخت پروژهٔ Firebase، دریافت تنظیمات واقعی و آزمون مهاجرت، هیچ کدی در صفحهٔ اصلی پیمانه فعال نشده است.

## وضعیت فعلی که از کد main بررسی شده است

- برنامه یک فایل مستقل `index.html` است و با HTML/CSS/JavaScript خالص روی GitHub Pages اجرا می‌شود.
- دیتابیس محلی IndexedDB با نام `peymaneh-professional` و نسخهٔ ۱ است.
- object storeهای فعلی: `recipes`، `media`، `collections`، `settings` و `meta`.
- رکورد تنظیمات با شناسهٔ `prefs` ذخیره می‌شود.
- تاریخ ویرایش رسپی‌ها و مجموعه‌ها در `updatedAt` و تاریخ ایجاد در `createdAt` قرار دارد.
- هر رسپی می‌تواند `imageIds`، `collectionIds`، `favorite`، `archived`، `deletedAt` و `viewedAt` داشته باشد.
- تصویرها می‌توانند شناسهٔ یک Blob در store رسانه، یک data URL یا یک نشانی خارجی باشند. حداکثر ۶ تصویر و حداکثر ۸ MiB برای هر فایل در فرم فعلی پذیرفته می‌شود؛ نوع‌های پذیرفته‌شده PNG، JPEG، WebP، GIF و AVIF هستند.
- سابقهٔ اخیر در `state.recent` و localStorage نگهداری می‌شود و در snapshot بازیابی هم قرار می‌گیرد.
- برنامه snapshot بازیابی را هم در IndexedDB و هم در localStorage نگهداری می‌کند.
- حذف معمولی رسپی soft-delete است؛ حذف دائمی از store محلی پاک می‌کند.
- واردکردن فایل پشتیبان فعلی برای شناسه‌های تکراری شناسهٔ جدید می‌سازد؛ این تابع نباید برای ادغام ابری استفاده شود، چون می‌تواند رسپی‌ها را تکثیر کند.

## معماری پیشنهادی برای نسخهٔ اجرایی

- Google login: Firebase Authentication با Google provider.
- رکوردها: Cloud Firestore، یک سند برای هر رسپی و هر مجموعه.
- عکس‌ها: Cloud Storage، با مسیر اختصاصی هر UID.
- دادهٔ محلی: حفظ IndexedDB فعلی برای عملکرد local-first و آفلاین.
- شناسهٔ کاربر: فقط Firebase Auth UID؛ ایمیل، نام یا آدرس Gmail نباید شناسهٔ مالکیت داده باشد.

### مسیرهای Cloud Firestore

```text
users/{uid}
users/{uid}/recipes/{recipeId}
users/{uid}/collections/{collectionId}
users/{uid}/settings/prefs
users/{uid}/metadata/sync
users/{uid}/metadata/recent
users/{uid}/metadata/migration
```

### مسیر فایل‌های رسانه

```text
users/{uid}/recipes/{recipeId}/{mediaId}
```

فایل‌ها در Firestore ذخیره نمی‌شوند. مسیر فایل در metadata رسپی/رسانه نگهداری می‌شود. برای دادهٔ خصوصی، از مسیر Storage و خواندن فایل با SDK احراز هویت‌شده استفاده شود؛ URL دارای download token نباید به‌عنوان راهکار اصلی حریم خصوصی در سند رسپی ذخیره شود.

## مواردی که قبل از فعال‌سازی باید در کد پیاده‌سازی شوند

1. **جداسازی محلی حساب‌ها:** دیتای IndexedDB فعلی global است و UID ندارد. قبل از فعال‌کردن چند حساب، لایهٔ ذخیره‌سازی باید دادهٔ محلی را به فضای guest و فضای namespace‌شدهٔ هر UID تفکیک کند. خروج از حساب یا ورود حساب دیگر نباید دادهٔ حساب قبلی را در UI نشان دهد.
2. **Claim امن دادهٔ قدیمی:** داده‌های فعلی هیچ مالک Google ندارند. در اولین ورود باید ابتدا پشتیبان کامل گرفته شود، تعداد رسپی/مجموعه/تصویر نمایش داده شود و دادهٔ محلی فقط با تأیید کاربر به UID انتخابی متصل شود. ورود حساب دوم نباید دادهٔ حساب اول را claim یا آپلود کند.
3. **مهاجرت قابل ادامه:** یک checkpoint پایدار، شناسه‌های ثابت و عملیات idempotent لازم است. در صورت قطع اینترنت یا بسته‌شدن صفحه، مهاجرت باید از آخرین مرحله ادامه پیدا کند. دادهٔ محلی تا زمان تأیید شمارش و صحت cloud حذف یا overwrite نشود.
4. **ادغام بدون تکثیر:** منطق Import فایل فعلی به‌دلیل ساخت شناسهٔ تازه هنگام برخورد، برای Cloud Sync مناسب نیست. همگام‌سازی باید با همان شناسهٔ موجود کار کند و هر رکورد را جداگانه ادغام کند.
5. **پوشش تمام داده‌ها:** رسپی‌ها، soft-delete، حذف دائمی، مجموعه‌ها، تنظیمات، سابقهٔ اخیر، تصویرها و recovery snapshot باید در طراحی sync پوشش داده شوند.
6. **حذف دائمی با tombstone:** حذف فوری سند cloud می‌تواند باعث بازگشت داده از دستگاه آفلاین دیگر شود. برای جلوگیری از resurrection، حذف باید ابتدا به‌صورت tombstone/version ثبت شود و پاک‌سازی فیزیکی فقط پس از اطمینان از همگام‌شدن دستگاه‌ها یا سیاست نگهداری انجام شود.
7. **تعارض و ساعت دستگاه:** زمان ISO محلی فعلی برای تعیین برندهٔ قطعی بین دستگاه‌ها قابل اعتماد نیست. metadata سمت سرور و نسخهٔ رکورد لازم است. هرگز صرفاً به ساعت سیستم کاربر تکیه نشود.
8. **صف آفلاین:** اگر outbox جداگانه اضافه می‌شود، باید در ارتقای کنترل‌شدهٔ نسخهٔ IndexedDB انجام شود و رکوردهای در صف به UID صحیح تعلق داشته باشند. نباید هر بار کل دیتابیس در یک سند واحد آپلود شود.
9. **تصاویر قدیمی:** هنگام مهاجرت، رکوردهای Blob از store رسانه خوانده و به Storage منتقل شوند؛ data URLها decode شوند؛ URLهای خارجی به‌عنوان external نگه داشته شوند، مگر آنکه مجوز ذخیرهٔ مجدد آن‌ها روشن باشد.
10. **حافظهٔ آفلاین Firebase:** persistence وب Firestore پیش‌فرض فعال نیست و فقط در Chrome، Safari و Firefox پشتیبانی می‌شود. حافظهٔ cache ممکن است پس از sign-out روی دستگاه باقی بماند؛ برای دستگاه اشتراکی باید از cache موقت یا پاک‌سازی کنترل‌شده پس از terminate کردن Firestore استفاده شود.
11. **حریم خصوصی Service Worker:** فقط shell برنامه cache شود؛ پاسخ‌های احراز هویت‌شده، اسناد کاربر و عکس‌های خصوصی نباید وارد Cache Storage عمومی برنامه شوند.

## نیازهای تنظیمات در Firebase Console

1. ساخت Firebase project و ثبت Web App.
2. فعال‌کردن Google در Authentication → Sign-in method.
3. اضافه‌کردن hostname دقیق سایت GitHub Pages به Authorized domains. hostname را از تنظیمات واقعی Pages بررسی کنید؛ path مخزن جزو hostname نیست.
4. ساخت Firestore Database در منطقهٔ مورد نظر؛ منطقه پس از ساخت به‌آسانی قابل تغییر نیست، پس قبل از انتخاب بررسی شود.
5. انتشار `firestore.rules` و آزمون آن با دو UID مجزا.
6. اگر تصاویر ابری لازم است: ایجاد Storage bucket، انتخاب منطقه و فعال‌کردن Blaze. بدون Storage، نسخهٔ اول باید بتواند متن رسپی‌ها را با Firestore همگام کند و عکس‌ها را محلی نگه دارد.
7. تنظیم بودجه و هشدار هزینه در Google Cloud Billing. هشدار بودجه سقف سخت هزینه نیست و جلوی مصرف را خودکار نمی‌گیرد.
8. ثبت و نگهداری امن `firebaseConfig` وب. این تنظیمات برای کلاینت عمومی است؛ Service Account و کلید Admin هرگز نباید در GitHub یا مرورگر قرار گیرد.

## تست خودکار قوانین امنیتی

تست‌ها در پوشهٔ مستقل `firebase/tests` قرار دارند و هیچ وابستگی‌ای به فایل اجرایی سایت ندارند.

برای اجرای محلی، Node.js 22 و Java 21 لازم است:

```bash
cd firebase
npm install
npm run test:rules
```

فرمان بالا Firestore Emulator و Storage Emulator را با شناسهٔ آزمایشی `demo-peymaneh-rules` اجرا می‌کند و تست‌ها را بدون اتصال به پروژهٔ واقعی یا Firebase Production می‌سنجد.

موارد پوشش‌داده‌شده:
- خواندن، نوشتن و حذف داده فقط توسط UID مالک.
- جلوگیری از خواندن/نوشتن بین دو حساب.
- پوشش مسیرهای recipes، collections، settings و metadata.
- ممنوعیت دسترسی بدون احراز هویت و حذف سند پروفایل.
- خصوصی‌بودن تصاویر و محدودیت خواندن/نوشتن بر اساس UID.
- رد فایل غیرتصویری و فایل بزرگ‌تر از ۸ MiB.

GitHub Actions همین تست‌ها را برای Pull Requestهای مرتبط اجرا می‌کند. تا وقتی اجرای سبز تست در Actions ثبت نشده باشد، قوانین تأیید runtime محسوب نمی‌شوند. Emulator آزمون محلی است و جای آزمون نهایی Rules منتشرشده در پروژهٔ واقعی را نمی‌گیرد.

## ترتیب پیاده‌سازی و معیار پذیرش

- مرحله A: راه‌اندازی Firebase و تست Rules؛ بدون تغییر در app.
- مرحله B: افزودن Auth و نمایش وضعیت حساب در UI؛ guest/local mode همچنان سالم بماند.
- مرحله C: جداسازی دادهٔ محلی بر اساس UID و تست خروج/تعویض حساب.
- مرحله D: export خودکار و مهاجرت اولیهٔ قابل ادامه برای متن، تنظیمات و مجموعه‌ها.
- مرحله E: همگام‌سازی افزایشی، صف آفلاین، tombstone و مدیریت تعارض.
- مرحله F: انتقال تصاویر به Storage و آزمون دسترسی خصوصی.
- مرحله G: آزمون چند دستگاه/مرورگر، شبکهٔ قطع‌شونده، دو حساب و بازیابی backup.

**معیار عدم انتشار:** اگر دادهٔ حساب A پس از خروج در حساب B دیده شود، اگر ورود به حساب دوم بتواند دادهٔ محلی حساب اول را claim کند، اگر قطع اینترنت باعث ازبین‌رفتن رکورد شود، یا اگر حذف دائمی از دستگاه دیگر برگردد، انتشار ممنوع است.

## منابع رسمی

- Firebase Web SDK: https://firebase.google.com/docs/web/setup
- Google Authentication: https://firebase.google.com/docs/auth/web/google-signin
- Firestore offline persistence: https://firebase.google.com/docs/firestore/manage-data/enable-offline
- Firestore Security Rules: https://firebase.google.com/docs/firestore/security/get-started
- Storage Web SDK and Blaze requirement: https://firebase.google.com/docs/storage/web/start
- Security Rules unit tests: https://firebase.google.com/docs/rules/unit-tests

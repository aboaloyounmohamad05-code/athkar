# أذكار الصباح والمساء – مشروع أندرويد

التطبيق يعرض ملف `app/src/main/assets/index.html` (نفس ملفك بالضبط) داخل WebView، ويعمل دون إنترنت.

## الطريقة 1: GitHub Actions (بدون تثبيت شيء)
1. أنشئ مستودعًا جديدًا على github.com وارفع محتويات هذا المجلد كلها (بما فيها المجلد المخفي `.github`).
2. افتح تبويب **Actions** ← **Build APK** ← **Run workflow**.
3. بعد دقيقتين تقريبًا نزّل `athkar-apk` من قسم Artifacts، وفكّ الضغط لتجد `app-debug.apk`.
4. انقله للهاتف وثبّته (فعّل "التثبيت من مصادر غير معروفة").

## الطريقة 2: Android Studio
افتح المجلد في Android Studio ← Build ← Build APK(s).

## الطريقة 3: سطر الأوامر
يلزم JDK 17 وAndroid SDK وGradle 8.9:
```
gradle assembleDebug
```
الناتج: `app/build/outputs/apk/debug/app-debug.apk`

## للنشر على متجر Play
أنشئ مفتاح توقيع وابنِ `bundleRelease` بدل `assembleDebug`.

## تعديل الأذكار
عدّل `app/src/main/assets/index.html` ثم أعد البناء.

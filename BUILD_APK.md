# بناء APK

## الطريقة 1: EAS (الأسهل)
    npm i -g pnpm@9.12.0 eas-cli
    pnpm install
    eas login
    eas build -p android --profile apk
عند انتهاء البناء يظهر رابط تنزيل الـ APK.

## الطريقة 2: GitHub Actions
ارفع المشروع إلى مستودع GitHub (خاص)، ثم: Actions ← Android APK ← Run workflow. نزّل الملف من Artifacts.
(لا ترفع ملف .env لأنه يحوي أسراراً.)

## الطريقة 3: على جهازك (يلزم Android Studio و JDK 17)
    pnpm install
    EXPO_PUBLIC_API_BASE_URL=https://cwaax.vfshj.workers.dev npx expo prebuild -p android
    cd android && ./gradlew assembleRelease

ملاحظات:
- APK الناتج من الطريقتين 2 و3 موقّع بمفتاح التجربة (debug): يصلح للتثبيت والاختبار، وليس للنشر في المتجر.
- الأزرار تعمل داخل APK الحقيقي، وليس داخل Expo Go (لأن التدوير يستخدم وحدة أصلية في modules/farm-orientation).

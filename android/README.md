# KBS Current Android 2.5.1 (versionCode 10)

This release embeds the same web build served by the matching Site release.
The Java shell retains local assets, file export/picker, native nested back, and foreground Firebase sync.
Protected Quality/Drive APIs still use the current KBS Site backend; this is not the independent Google AI Studio migration.

## Installation identity

Default application ID is `com.kbs.industrial.current`, visible as **KBS الحالي**.
The original `com.kbs.industrial` release signing key is unavailable. This is a separate install, not an update signed as the old application.
It keeps the old application and its unsubmitted local edits intact. Sign in with the same Firebase account for synchronized data.
New app cache, pending edits and authentication are isolated by Android; the old app's local data is not automatically imported.

## Build

1. Build the web app from the same source, then run `node scripts/package-android-assets.mjs`.
2. Standard path: JDK 17+, Gradle 8.11.1+, Android platform 36 and build-tools 35.0.0. Run `gradle :app:assembleRelease` from android/.
3. Set private `KBS_KEYSTORE` and `KBS_KEYSTORE_PASSWORD` for signing; alias defaults to `kbs-current-release` or use `KBS_KEY_ALIAS`. Missing signing variables produce an unsigned release, not an installable signed release.
4. Alternative used for this verified build: `python3 scripts/build-android-direct.py --sdk-root SDK --maven-dir MAVEN --signing-key KEY --signing-password-file PASSWORD_FILE --output APK`. The Maven files must match `android/direct-dependencies.json`; paths/hashes are checked before use. SDK files come from Google; Maven files from Google Maven or Maven Central. No build-time lint JARs are packaged as app code.
5. Verify with Android `apksigner verify --verbose --print-certs` and `zipalign -c -P 16 4`.

Only someone who possesses the **original** key may build a compatible old-app update using `KBS_ANDROID_APPLICATION_ID=com.kbs.industrial`, `KBS_KEY_ALIAS=kbs-release`, and the original key/password. Do not attempt to sign the old application ID with the new key or delete user data to work around a signature mismatch.

The new signing key is delivered separately as a private backup; it must not be committed, published or bundled in the APK. Keep that backup for future updates.

No physical-device or Android emulator execution is claimed for this release. WebView viewport settings, the React startup reset, API routing and packaged-asset parity have automated checks.

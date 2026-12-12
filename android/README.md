# Pera Android wrapper

Android WebView shell for the Pera web app. The Gradle pre-build task copies the current root web files into the app assets so Android uses the same Firebase-connected UI as the website.

## Build locally

Use JDK 17, Android SDK Platform 36, and Gradle 8.13. From this directory run:

```sh
gradle assembleDebug
```

The installable, debug-signed preview APK is written to `app/build/outputs/apk/debug/app-debug.apk`. This preview APK is not signed for Google Play publishing.

# Pera Android

Android Studio project for the Pera app.

## Firebase setup

Download the Android configuration file for package `com.pera.social` from Firebase Console and save it as `app/google-services.json`. The configuration file is intentionally excluded from this public repository.

## Build

1. Open this `android` folder in Android Studio.
2. Select a supported Gradle JDK (JDK 21 works with this project).
3. Wait for Gradle sync, then use **Build > Generate App Bundles or APKs > Generate APKs**.

## Notifications

The Android app is configured to receive and display Firebase Cloud Messaging (FCM) notifications and requests Android notification permission. Automatically sending a notification when a Firestore chat message arrives still needs a trusted server-side sender. Do not put Firebase Admin credentials inside the Android app.

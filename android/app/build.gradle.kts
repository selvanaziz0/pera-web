plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val releaseAdMobAppId = providers.gradleProperty("admobAppId").orNull.orEmpty()
val releaseAdMobBannerUnitId = providers.gradleProperty("admobBannerUnitId").orNull.orEmpty()

android {
    namespace = "com.pera.social"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.pera.social"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        debug {
            buildConfigField("String", "ADMOB_APP_ID", "\"ca-app-pub-3940256099942544~3347511713\"")
            buildConfigField("String", "ADMOB_BANNER_UNIT_ID", "\"ca-app-pub-3940256099942544/9214589741\"")
        }
        release {
            // No live ads ship until an adult-owned AdMob account provides these IDs.
            buildConfigField("String", "ADMOB_APP_ID", "\"$releaseAdMobAppId\"")
            buildConfigField("String", "ADMOB_BANNER_UNIT_ID", "\"$releaseAdMobBannerUnitId\"")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.12.2")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("com.google.android.libraries.ads.mobile.sdk:ads-mobile-sdk:1.7.0")
}

val webSource = rootProject.projectDir.parentFile.let { root ->
    if (root.resolve("app.html").isFile) root else root.resolve("web")
}

val syncPeraWebAssets by tasks.registering(Copy::class) {
    from(webSource) {
        include("app.html", "app.js", "auth-ui.js", "favicon.svg", "i18n.js", "index.html", "legal.js", "social.js")
    }
    into(layout.projectDirectory.dir("src/main/assets/pera"))
}

tasks.named("preBuild").configure {
    dependsOn(syncPeraWebAssets)
}


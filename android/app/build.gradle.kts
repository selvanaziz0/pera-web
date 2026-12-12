plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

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


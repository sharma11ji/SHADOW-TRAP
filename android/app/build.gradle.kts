plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.shadowtrap.game"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.shadowtrap.game"
        minSdk = 24
        targetSdk = 35
        versionCode = (project.findProperty("SHADOW_TRAP_VERSION_CODE") as String?)?.toIntOrNull() ?: 10
        versionName = (project.findProperty("SHADOW_TRAP_VERSION_NAME") as String?) ?: "10.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Optional plain-text release summary packaged with the build; never holds secrets or APK URLs.
        buildConfigField(
            "String",
            "RELEASE_WHATS_NEW",
            "\"${(project.findProperty("SHADOW_TRAP_WHATS_NEW") as String? ?: "").replace("\"", "\\\"")}\""
        )
    }

    // Signing credentials are NEVER hardcoded or stored in source control.
    // Supply them exclusively via CI/CD environment variables at release build time.
    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (!keystorePath.isNullOrBlank()) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (!keystorePath.isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true
    }
}

dependencies {
    // Official Google Play In-App Updates API
    implementation("com.google.android.play:app-update:2.1.0")
    implementation("com.google.android.play:app-update-ktx:2.1.0")

    // Official Google Play Games Services v2 SDK (preserved & initialized alongside updates)
    implementation("com.google.android.gms:play-services-games-v2:20.1.2")

    // AndroidX core & secure WebView asset serving
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.webkit:webkit:1.12.1")

    // Unit testing (uses official Play Core FakeAppUpdateManager)
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("androidx.test:core:1.6.1")
}

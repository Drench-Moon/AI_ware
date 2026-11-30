plugins {
    id("com.android.application")
    kotlin("android")
}

android {
    namespace = "com.jiaqi.coctimer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.jiaqi.coctimer"
        minSdk = 26
        targetSdk = 35
        versionCode = 16
        versionName = "0.5.10"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    // The OCR model is bundled in the APK; recognition does not require GMS or a network.
    implementation("com.google.mlkit:text-recognition-chinese:16.0.1")
    testImplementation("junit:junit:4.13.2")
}

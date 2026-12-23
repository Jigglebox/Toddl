# Building Toddl for the App Store and Google Play

The app is a Capacitor project: the web app in `www/` is wrapped in native
shells in `ios/` (Xcode) and `android/` (Android Studio / Gradle).

Whenever you change anything in `www/`, re-sync it into both native
projects before building:

```bash
npm install
npx cap sync
```

---

## Releasing from GitHub Actions (no Mac needed)

*Actions → Build mobile apps → Run workflow* with **publish** ticked
signs both apps and uploads them: iOS to App Store Connect (TestFlight),
Android to the Play **internal testing** track. The version name comes
from `package.json`, the build number from the workflow run number.
Leave *play_status* on `draft` until the app has been published once.

A merge to `main` builds Android only. The iOS job runs when the workflow
is started by hand, because GitHub's Mac runners are often busy. If no Mac
picks the job up within GitHub's 15 minutes, *Retry iOS build* starts it
again, up to three times.

Repository secrets it needs (*Settings → Secrets and variables → Actions*):

| Secret | What it is |
| --- | --- |
| `APPLE_TEAM_ID` | 10-character Team ID from developer.apple.com → Membership |
| `APP_STORE_CONNECT_KEY_ID` | App Store Connect → Users and Access → Integrations → API key, **Admin** role |
| `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID shown on that same page |
| `APP_STORE_CONNECT_KEY_P8` | Full text of the downloaded `AuthKey_XXXX.p8` |
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 toddl-release.keystore` (upload key, see below) |
| `ANDROID_KEYSTORE_PASSWORD` / `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD` | The keystore's passwords and alias |
| `PLAY_SERVICE_ACCOUNT_JSON` | Google Cloud service account key (JSON) invited in Play Console → Users and permissions with release rights |

One-time store setup the workflow cannot do: create the app record in
App Store Connect (bundle id `com.jigglebox.toddl`) and in Play Console,
and upload the **first** Android bundle by hand (download the
`toddl-android-release-aab` artifact from a publish run), because the
Play API only accepts uploads for an app that already has one.

## iOS (Xcode → App Store)

Requires a Mac with Xcode 15+ and CocoaPods (`sudo gem install cocoapods`).

```bash
npx cap sync ios          # runs pod install on macOS
npx cap open ios          # opens ios/App/App.xcworkspace in Xcode
```

Then in Xcode:

1. Select the **App** target → *Signing & Capabilities* → choose your Apple
   Developer team. The bundle ID is `com.jigglebox.toddl` (change it in both
   Xcode and `capacitor.config.json` if you need a different one).
2. Select **Any iOS Device (arm64)** and run *Product → Archive*.
3. In the Organizer, **Distribute App → App Store Connect → Upload**.
4. In [App Store Connect](https://appstoreconnect.apple.com): create the app,
   pick the build, fill in metadata, and submit for review.

App Store specifics for a toddler app:

- Set the **age rating** questionnaire honestly (lands at 4+).
- To appear in the **Kids category**, opt in under *App Information →
  Kids Category* (ages 5 and under). Kids-category apps must have **no
  third-party analytics or advertising**, and purchases and outbound
  links must sit behind a parental gate. Toddl has no analytics, no ads
  and no external links; its one purchase lives inside the grown-ups
  panel, behind the press-and-hold gate. Apple's reviewers sometimes ask
  for a stronger gate than a hold (a typed answer, say) — be ready to
  swap it if they do.
- You'll need a **privacy policy URL** even for an app that collects
  nothing; state that no data is collected. In the App Privacy section,
  declare "Data Not Collected".

## Android (Android Studio / Gradle → Google Play)

Requires the Android SDK (installed automatically by Android Studio).

```bash
npx cap sync android
npx cap open android      # opens android/ in Android Studio
```

Or build from the command line:

```bash
cd android
./gradlew assembleDebug   # installable test APK
./gradlew bundleRelease   # app bundle for Play (needs signing, below)
```

The GitHub Actions workflow (`.github/workflows/build-mobile.yml`) also
builds a debug APK and an unsigned release AAB on every push — grab them
from the workflow run's artifacts.

### Signing for Play

Create a keystore once and keep it safe (do **not** commit it — it's
gitignored):

```bash
keytool -genkey -v -keystore toddl-release.keystore \
  -alias toddl -keyalg RSA -keysize 2048 -validity 10000
```

Then either put `storeFile`, `storePassword`, `keyAlias` and `keyPassword`
in `android/keystore.properties` (uncommitted; `app/build.gradle` reads it),
or set the same values as the `TODDL_KEYSTORE_FILE`, `TODDL_KEYSTORE_PASSWORD`,
`TODDL_KEY_ALIAS` and `TODDL_KEY_PASSWORD` environment variables. Upload the `.aab` in the
[Play Console](https://play.google.com/console).

Google Play specifics for a toddler app:

- In *Policy → App content*, complete the **Target audience** section
  (ages 5 and under). This puts the app under the **Families policy**.
- Complete the **Data safety** form: Toddl collects nothing and shares
  nothing. (It does fetch its own web files, and talks to Play Billing
  for the one purchase.)
- Families-policy apps must not have ads/analytics SDKs — Toddl has zero
  third-party dependencies at runtime, so it complies as-is.
- Provide a privacy policy URL stating no data is collected.
- Complete the content rating (IARC) questionnaire (rates Everyone).

## The in-app purchases (add-ons)

Toddl sells one-time add-ons: green Santa hats for the free Christmas
theme, and the Birthday theme. The code is in `www/js/store.js` and
uses the `@capgo/native-purchases` plugin (StoreKit 2 on iOS, which is
why the app's minimum is **iOS 15**; Play Billing on Android). Nothing
runs on a server.

Create the product with this exact id in both stores:

```
toddl_christmas_green_hats   $0.99
toddl_birthday_theme         $0.99
toddl_your_voice             $2.99
```

- **App Store Connect:** *Monetization → In-App Purchases → +* →
  **Non-Consumable**, product id and price as above, add a
  display name, description and the review screenshot, and attach it to
  the app version you submit. Sign the Paid Applications agreement
  first or no product will load.
- **Google Play Console:** *Monetize → Products → In-app products →
  Create product* (one-time, not a subscription), same id and price,
  then **Activate**. Products only load for builds installed from Play,
  so test through an internal-testing track with a licence-tester
  account.

Until the product exists, the Buy button reports that the purchase did
not go through and unlocks nothing. The panel shows the store's own
localized price once the product loads, and offers *Restore purchase*
(required by Apple for non-consumables).

To preview the green hats without a store, open the web app with
`?hats=green` on the address (and `?hats=red` to put it back). That
switch does not exist inside the store apps, which load a fixed address.

### Versioning

Bump before each store upload:

- **Android:** `versionCode` (integer, must increase every upload) and
  `versionName` in `android/app/build.gradle`.
- **iOS:** *Version* and *Build* on the App target in Xcode (or
  `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` in the project file).

### Icons & splash screens

All native icons/splashes are generated from `resources/`:

```bash
node resources/make-assets.js     # rasterize the SVG sources
npx capacitor-assets generate     # regenerate all platform assets
```

Edit `resources/icon.svg` (and the splash SVG inside
`resources/make-assets.js`) and re-run both commands to rebrand.

## Grown-ups' voice recordings

The grown-ups menu has a **Your voice** tab (its own $2.99 add-on; the
Birthday theme's birthday message works without it) where a parent records their own voice for Toddl's
lines. Recordings are WAV files saved only on the device
(`www/js/voices.js`): the app's Library folder without iCloud backup on
iOS (`@capacitor/filesystem`, `LIBRARY_NO_CLOUD`), app files on Android
excluded from Google backups by `res/xml/backup_rules.xml` and
`data_extraction_rules.xml`, and IndexedDB on the web. Nothing is
uploaded. The app asks for microphone permission
(`NSMicrophoneUsageDescription`, `RECORD_AUDIO`) the first time a grown-up
taps Record. On the web, `?birthday=on` previews the Birthday theme and `?voice=on` Your voice.

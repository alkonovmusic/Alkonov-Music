#!/bin/bash
# Сборка ipa на Mac. Запускается из .github/workflows/ios.yml, там заданы VER и секреты IOS_*.
# Есть секреты IOS_P12_BASE64 и IOS_PROFILE_BASE64 → подписанный ipa. Иначе → неподписанный (ставится через Sideloadly/AltStore).
set -euo pipefail
: "${VER:?нет VER}"
OUT_DIR="$GITHUB_WORKSPACE/out"
mkdir -p "$OUT_DIR"
OUT="$OUT_DIR/AlkonovMusic-$VER-iphone.ipa"
ARCHIVE="$RUNNER_TEMP/App.xcarchive"
METHOD="${IOS_EXPORT_METHOD:-ad-hoc}"

cd "$GITHUB_WORKSPACE/ios/App"

# иконка 1024×1024 и номер версии
sips -z 1024 1024 "$GITHUB_WORKSPACE/build/ios-icon.png" --out App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png >/dev/null
IFS=. read -r MA MI PA <<< "$VER"
BUILD=$((MA*10000 + MI*100 + PA))
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VER" App/Info.plist
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD" App/Info.plist

# фоновое воспроизведение: музыка играет при свёрнутом приложении и выключенном экране, кнопки на экране блокировки
/usr/libexec/PlistBuddy -c "Add :UIBackgroundModes array" App/Info.plist 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :UIBackgroundModes:0 string audio" App/Info.plist 2>/dev/null || true
if ! grep -q "AVAudioSession" App/AppDelegate.swift; then
  perl -0pi -e 's/import UIKit/import UIKit\nimport AVFoundation/; s|// Override point for customization after application launch\.|try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)\n        try? AVAudioSession.sharedInstance().setActive(true)|' App/AppDelegate.swift
  grep -q "AVAudioSession" App/AppDelegate.swift || echo "::warning::AppDelegate.swift не изменён, фоновый звук может не работать"
fi

if [ -n "${IOS_P12_BASE64:-}" ] && [ -n "${IOS_PROFILE_BASE64:-}" ]; then
  echo "Подписываю ($METHOD)"
  KC="$RUNNER_TEMP/build.keychain-db"
  KCPASS=$(openssl rand -hex 16)
  security create-keychain -p "$KCPASS" "$KC"
  security set-keychain-settings -lut 21600 "$KC"
  security unlock-keychain -p "$KCPASS" "$KC"
  security list-keychains -d user -s "$KC" $(security list-keychains -d user | tr -d '"')
  echo "$IOS_P12_BASE64" | base64 -d > "$RUNNER_TEMP/cert.p12"
  security import "$RUNNER_TEMP/cert.p12" -k "$KC" -P "$IOS_P12_PASSWORD" -T /usr/bin/codesign -T /usr/bin/security
  security set-key-partition-list -S apple-tool:,apple: -s -k "$KCPASS" "$KC" >/dev/null
  PROFILES="$HOME/Library/MobileDevice/Provisioning Profiles"
  mkdir -p "$PROFILES"
  echo "$IOS_PROFILE_BASE64" | base64 -d > "$RUNNER_TEMP/profile.mobileprovision"
  UUID=$(security cms -D -i "$RUNNER_TEMP/profile.mobileprovision" | plutil -extract UUID raw -)
  cp "$RUNNER_TEMP/profile.mobileprovision" "$PROFILES/$UUID.mobileprovision"

  xcodebuild -project App.xcodeproj -scheme App -configuration Release -sdk iphoneos -archivePath "$ARCHIVE" archive \
    DEVELOPMENT_TEAM="$IOS_TEAM_ID" CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="Apple Distribution" \
    PROVISIONING_PROFILE_SPECIFIER="$IOS_PROFILE_NAME" OTHER_CODE_SIGN_FLAGS="--keychain $KC"

  cat > "$RUNNER_TEMP/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>$METHOD</string>
  <key>teamID</key><string>$IOS_TEAM_ID</string>
  <key>signingStyle</key><string>manual</string>
  <key>signingCertificate</key><string>Apple Distribution</string>
  <key>provisioningProfiles</key><dict><key>app.alkonov.music</key><string>$IOS_PROFILE_NAME</string></dict>
</dict></plist>
PLIST
  xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportPath "$RUNNER_TEMP/export" -exportOptionsPlist "$RUNNER_TEMP/ExportOptions.plist"
  cp "$RUNNER_TEMP"/export/*.ipa "$OUT"
else
  echo "Секретов подписи нет: собираю неподписанный ipa"
  xcodebuild -project App.xcodeproj -scheme App -configuration Release -sdk iphoneos -archivePath "$ARCHIVE" archive \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO
  mkdir -p "$RUNNER_TEMP/ipa/Payload"
  cp -R "$ARCHIVE/Products/Applications/App.app" "$RUNNER_TEMP/ipa/Payload/"
  (cd "$RUNNER_TEMP/ipa" && zip -qr "$OUT" Payload)
fi
echo "Готово: $OUT"

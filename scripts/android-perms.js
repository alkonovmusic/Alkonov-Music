// Только для apk: добавляет в AndroidManifest разрешения для уведомления с кнопками плеера и экрана блокировки.
const fs = require('fs'), path = require('path');
const f = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(f)) { console.log('android-perms: манифест не найден, пропускаю'); process.exit(0); }
let x = fs.readFileSync(f, 'utf8');
const need = ['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'WAKE_LOCK', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'];
const add = need.filter(p => !x.includes('android.permission.' + p)).map(p => '    <uses-permission android:name="android.permission.' + p + '" />\n').join('');
if (add) { x = x.replace(/<\/manifest>/, add + '</manifest>'); fs.writeFileSync(f, x); }
console.log('android-perms: готово' + (add ? ' (разрешения добавлены)' : ' (уже были)'));

// Нативный плеер: сервис Media3 объявляется в манифесте, зависимости добавляются в app/build.gradle.
(function patchNativePlayer() {
  let m = fs.readFileSync(f, 'utf8');
  if (!m.includes('.PlaybackService')) {
    m = m.replace(/<\/application>/, `        <service android:name=".PlaybackService" android:exported="true" android:foregroundServiceType="mediaPlayback">
            <intent-filter><action android:name="androidx.media3.session.MediaSessionService" /></intent-filter>
        </service>
    </application>`);
    fs.writeFileSync(f, m);
  }
  // виджет рабочего стола: приёмник в манифесте и ресурсы (разметка, описание, фон)
  m = fs.readFileSync(f, 'utf8');
  if (!m.includes('.AlkWidget')) {
    m = m.replace(/<\/application>/, `        <receiver android:name=".AlkWidget" android:exported="true">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/alk_widget_info" />
        </receiver>
    </application>`);
    fs.writeFileSync(f, m);
  }
  const res = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
  for (const [src, dir] of [['alk_widget.xml', 'layout'], ['alk_widget_info.xml', 'xml'], ['alk_widget_bg.xml', 'drawable']]) {
    fs.mkdirSync(path.join(res, dir), { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'native', 'res', src), path.join(res, dir, src));
  }
  const g = path.join(__dirname, '..', 'android', 'app', 'build.gradle');
  if (fs.existsSync(g)) {
    let b = fs.readFileSync(g, 'utf8');
    if (b.includes('androidx.media3') && !b.includes('media3-exoplayer-hls')) {
      // HLS нужен для треков SoundCloud без обычного mp3-файла
      b = b.replace('implementation "androidx.media3:media3-exoplayer:1.5.1"', 'implementation "androidx.media3:media3-exoplayer:1.5.1"\n    implementation "androidx.media3:media3-exoplayer-hls:1.5.1"');
      fs.writeFileSync(g, b);
    }
    if (!b.includes('androidx.media3')) {
      b = b.replace(/dependencies\s*\{/, `dependencies {
    implementation "androidx.media3:media3-exoplayer:1.5.1"
    implementation "androidx.media3:media3-exoplayer-hls:1.5.1"
    implementation "androidx.media3:media3-session:1.5.1"
    implementation "androidx.media3:media3-datasource:1.5.1"`);
      fs.writeFileSync(g, b);
    }
  }
  console.log('android-perms: сервис и зависимости нативного плеера на месте');
})();

// Фоновое воспроизведение: WebView не засыпает при сворачивании и выключенном экране, MainActivity пересоздаётся известным рабочим кодом.
// Кнопка «Назад» сворачивает приложение (в index.html через @capacitor/app), поэтому музыка не обрывается.
(function patchMainActivity() {
  const root = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java');
  const find = d => {
    if (!fs.existsSync(d)) return null;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { const r = find(p); if (r) return r; }
      else if (e.name === 'MainActivity.java') return p;
    }
    return null;
  };
  const file = find(root);
  if (!file) { console.log('android-perms: MainActivity.java не найден, пропускаю'); return; }
  const src = fs.readFileSync(file, 'utf8');
  const pkg = (src.match(/^\s*package\s+([\w.]+)\s*;/m) || [])[1];
  if (!pkg) { console.log('android-perms: не нашёл package в MainActivity, пропускаю'); return; }
  // java-файлы нативного плеера копируются в пакет приложения (шаблоны в scripts/native, __PKG__ заменяется на пакет)
  for (const n of ['PlaybackService', 'AlkPlayerPlugin', 'AlkWidget']) {
    const tpl = fs.readFileSync(path.join(__dirname, 'native', n + '.java.tpl'), 'utf8').replace(/__PKG__/g, pkg);
    fs.writeFileSync(path.join(path.dirname(file), n + '.java'), tpl);
  }
  if (src.includes('AlkPlayerPlugin')) { console.log('android-perms: MainActivity уже настроена'); return; }
  const out = `package ${pkg};

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(AlkPlayerPlugin.class);
    super.onCreate(savedInstanceState);
  }

  @Override
  public void onStart() {
    super.onStart();
    try {
      WebView w = getBridge().getWebView();
      if (w != null) w.getSettings().setMediaPlaybackRequiresUserGesture(false);
    } catch (Throwable t) { }
  }

  @Override
  public void onPause() {
    super.onPause();
    keepAlive();
  }

  @Override
  public void onStop() {
    super.onStop();
    keepAlive();
  }

  // не даём WebView останавливать таймеры и звук, когда приложение свёрнуто
  private void keepAlive() {
    try {
      WebView w = getBridge().getWebView();
      if (w != null) w.resumeTimers();
    } catch (Throwable t) { }
  }
}
`;
  fs.writeFileSync(file, out);
  console.log('android-perms: MainActivity настроена для фонового воспроизведения');
})();

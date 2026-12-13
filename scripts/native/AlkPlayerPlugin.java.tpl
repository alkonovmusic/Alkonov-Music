package __PKG__;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.PermissionState;
import android.app.Activity;
import android.content.ComponentName;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationManagerCompat;
import java.io.File;
import com.getcapacitor.JSArray;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;
import java.util.Arrays;
import java.util.Comparator;

/** Мост между веб-частью и ExoPlayer из PlaybackService. Все обращения к плееру идут через главный поток. */
@CapacitorPlugin(name = "AlkPlayer", permissions = { @Permission(strings = { "android.permission.POST_NOTIFICATIONS" }, alias = "notifications") })
public class AlkPlayerPlugin extends Plugin {
  private final Handler ui = new Handler(Looper.getMainLooper());
  private ExoPlayer attached;
  private Player.Listener listener;
  private boolean ticking;

  @Override
  public void load() {
    PlaybackService.hook = a -> {
      JSObject o = new JSObject();
      o.put("t", "remote");
      o.put("action", a);
      notifyListeners("ev", o);
    };
  }

  @Override
  protected void handleOnDestroy() {
    PlaybackService.hook = null; // веб-часть закрыта, плеер и уведомление остаются
    ticking = false;
    if (attached != null && listener != null) attached.removeListener(listener);
    attached = null;
    super.handleOnDestroy();
  }

  private void emit(String t) {
    ExoPlayer p = attached;
    JSObject o = new JSObject();
    o.put("t", t);
    if (p != null) {
      o.put("pos", p.getCurrentPosition());
      long d = p.getDuration();
      o.put("dur", d == C.TIME_UNSET ? -1 : d);
    }
    notifyListeners("ev", o);
  }

  private void attach() {
    ExoPlayer p = PlaybackService.exo;
    if (p == null || p == attached) return;
    if (attached != null && listener != null) attached.removeListener(listener);
    attached = p;
    listener = new Player.Listener() {
      @Override public void onPlayWhenReadyChanged(boolean pwr, int reason) { emit(pwr ? "play" : "pause"); }
      @Override public void onPlaybackStateChanged(int st) {
        if (st == Player.STATE_ENDED) emit("ended");
        else if (st == Player.STATE_READY) emit("ready");
      }
      @Override public void onMediaItemTransition(MediaItem item, int reason) {
        // сам плеер перешёл к следующему треку очереди (страница могла быть закрыта)
        if (item == null || item.localConfiguration == null
            || reason == Player.MEDIA_ITEM_TRANSITION_REASON_PLAYLIST_CHANGED
            || reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT) return;
        JSObject o = new JSObject();
        o.put("t", "item");
        o.put("id", item.mediaId);
        o.put("url", item.localConfiguration.uri.toString());
        long d = attached == null ? C.TIME_UNSET : attached.getDuration();
        o.put("dur", d == C.TIME_UNSET ? -1 : d);
        o.put("pos", 0);
        notifyListeners("ev", o);
      }
      @Override public void onPlayerError(PlaybackException e) {
        JSObject o = new JSObject();
        o.put("t", "error");
        o.put("msg", e.getErrorCodeName());
        notifyListeners("ev", o);
      }
    };
    p.addListener(listener);
    if (!ticking) {
      ticking = true;
      ui.postDelayed(new Runnable() {
        @Override public void run() {
          if (!ticking) return;
          if (attached != null && attached.isPlaying()) emit("tick");
          ui.postDelayed(this, 500);
        }
      }, 500);
    }
  }

  private void withPlayer(PluginCall call, Runnable r) {
    ui.post(() -> {
      try {
        if (PlaybackService.exo != null) { attach(); r.run(); return; }
        PlaybackService.pending = () -> { attach(); r.run(); };
        Context c = getContext();
        c.startService(new Intent(c, PlaybackService.class));
      } catch (Throwable e) {
        call.reject(String.valueOf(e.getMessage()));
      }
    });
  }

  /** Пока приложение свёрнуто, WebView не должен засыпать: иначе очередь не пополняется и играет один-два трека. */
  @Override
  protected void handleOnPause() {
    super.handleOnPause();
    keepAwake();
  }

  @Override
  protected void handleOnStop() {
    super.handleOnStop();
    keepAwake();
  }

  private void keepAwake() {
    final Runnable r = () -> {
      try { getBridge().getWebView().resumeTimers(); } catch (Throwable e) { }
    };
    ui.post(r);
    ui.postDelayed(r, 400);
    ui.postDelayed(r, 1500);
  }

  @PluginMethod
  public void load(PluginCall call) {
    final JSONObject data = call.getData();
    final long start = call.getData().optLong("start", 0);
    final boolean play = Boolean.TRUE.equals(call.getBoolean("play", false));
    final float vol = call.getFloat("vol", 1f);
    final float rate = call.getFloat("rate", 1f);
    final boolean pitch = Boolean.TRUE.equals(call.getBoolean("pitch", true));
    withPlayer(call, () -> {
      MediaItem it = item(data);
      ExoPlayer p = PlaybackService.exo;
      p.setVolume(vol);
      p.setPlaybackParameters(new PlaybackParameters(rate, pitch ? 1f : rate));
      p.setMediaItem(it, start);
      p.prepare();
      p.setPlayWhenReady(play);
      call.resolve();
    });
  }

  private static MediaItem item(JSONObject o) {
    MediaMetadata.Builder md = new MediaMetadata.Builder()
        .setTitle(o.optString("title", "")).setArtist(o.optString("artist", "")).setAlbumTitle(o.optString("album", ""));
    String art = o.optString("artwork", "");
    if (art.length() > 0 && !art.startsWith("blob:")) md.setArtworkUri(Uri.parse(art));
    return new MediaItem.Builder().setMediaId(o.optString("id", "")).setUri(o.optString("url", ""))
        .setMediaMetadata(md.build()).build();
  }

  /** Подменяет «хвост» очереди после текущего трека. Если плеер уже ушёл дальше (id не совпал), ничего не меняет. */
  @PluginMethod
  public void setQueue(PluginCall call) {
    final String cid = call.getString("currentId", "");
    final JSArray items = call.getArray("items");
    ui.post(() -> {
      try {
        ExoPlayer p = PlaybackService.exo;
        MediaItem c = p == null ? null : p.getCurrentMediaItem();
        if (c == null || !c.mediaId.equals(cid)) { call.resolve(); return; }
        int ci = p.getCurrentMediaItemIndex();
        if (p.getMediaItemCount() > ci + 1) p.removeMediaItems(ci + 1, p.getMediaItemCount());
        if (ci > 5) p.removeMediaItems(0, ci - 5); // историю для «назад» держим короткой
        List<MediaItem> l = new ArrayList<>();
        for (int i = 0; items != null && i < items.length(); i++) l.add(item(items.getJSONObject(i)));
        if (!l.isEmpty()) p.addMediaItems(l);
        call.resolve();
      } catch (Throwable e) {
        call.reject(String.valueOf(e.getMessage()));
      }
    });
  }

  @PluginMethod
  public void setEq(PluginCall call) {
    final JSArray g = call.getArray("eq"), f = call.getArray("freqs");
    final double bass = call.getData().optDouble("bass", 0), treble = call.getData().optDouble("treble", 0), gain = call.getData().optDouble("gain", 0);
    ui.post(() -> {
      try {
        int n = Math.min(g.length(), f.length());
        double[] gs = new double[n], fs = new double[n];
        for (int i = 0; i < n; i++) { gs[i] = g.getDouble(i); fs[i] = f.getDouble(i); }
        PlaybackService.applyFx(gs, fs, bass * 0.12, treble * 0.12, gain);
      } catch (Throwable e) { }
      call.resolve();
    });
  }

  @PluginMethod
  public void setRepeat(PluginCall call) {
    final boolean one = Boolean.TRUE.equals(call.getBoolean("one", false));
    ui.post(() -> {
      ExoPlayer p = PlaybackService.exo;
      if (p != null) p.setRepeatMode(one ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF);
      call.resolve();
    });
  }

  /** Что сейчас играет в плеере: страница после перезапуска по этому подхватывает музыку. */
  @PluginMethod
  public void getState(PluginCall call) {
    ui.post(() -> {
      JSObject r = new JSObject();
      ExoPlayer p = PlaybackService.exo;
      MediaItem c = p == null ? null : p.getCurrentMediaItem();
      if (c != null && c.localConfiguration != null) {
        attach();
        long d = p.getDuration();
        r.put("has", true);
        r.put("id", c.mediaId);
        r.put("url", c.localConfiguration.uri.toString());
        r.put("playing", p.getPlayWhenReady() && p.getPlaybackState() != Player.STATE_ENDED);
        r.put("pos", p.getCurrentPosition());
        r.put("dur", d == C.TIME_UNSET ? -1 : d);
      }
      call.resolve(r);
    });
  }

  @PluginMethod
  public void play(PluginCall call) {
    withPlayer(call, () -> {
      ExoPlayer p = PlaybackService.exo;
      if (p.getPlaybackState() == Player.STATE_IDLE) p.prepare();
      p.setPlayWhenReady(true);
      call.resolve();
    });
  }

  @PluginMethod
  public void pause(PluginCall call) {
    ui.post(() -> {
      ExoPlayer p = PlaybackService.exo;
      if (p != null) p.setPlayWhenReady(false);
      call.resolve();
    });
  }

  @PluginMethod
  public void stop(PluginCall call) {
    ui.post(() -> {
      ExoPlayer p = PlaybackService.exo;
      if (p != null) { p.stop(); p.clearMediaItems(); }
      call.resolve();
    });
  }

  @PluginMethod
  public void seek(PluginCall call) {
    final long ms = call.getData().optLong("ms", 0);
    ui.post(() -> {
      ExoPlayer p = PlaybackService.exo;
      if (p != null) p.seekTo(Math.max(0, ms));
      call.resolve();
    });
  }

  /** Плавное затухание в конце и нарастание в начале трека (мс), 0 = выкл. */
  @PluginMethod
  public void setFade(PluginCall call) {
    Integer ms = call.getInt("ms", 0);
    PlaybackService.fadeMs = ms == null ? 0 : Math.max(0, ms);
    call.resolve();
  }

  /** Пропуск длинной тишины внутри трека. */
  @PluginMethod
  public void setSkipSilence(PluginCall call) {
    final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
    PlaybackService.skipSilence = on;
    ui.post(() -> {
      try {
        ExoPlayer p = PlaybackService.exo;
        if (p != null) p.setSkipSilenceEnabled(on);
      } catch (Throwable e) { }
      call.resolve();
    });
  }

  @PluginMethod
  public void setVolume(PluginCall call) {
    final float v = call.getFloat("v", 1f);
    ui.post(() -> {
      ExoPlayer p = PlaybackService.exo;
      PlaybackService.baseVol = Math.max(0f, Math.min(1f, v));
      if (p != null) p.setVolume(Math.max(0f, Math.min(1f, v)));
      call.resolve();
    });
  }

  @PluginMethod
  public void setSpeed(PluginCall call) {
    final float r = call.getFloat("rate", 1f);
    final boolean keep = Boolean.TRUE.equals(call.getBoolean("pitch", true));
    ui.post(() -> {
      ExoPlayer p = PlaybackService.exo;
      if (p != null) p.setPlaybackParameters(new PlaybackParameters(r, keep ? 1f : r));
      call.resolve();
    });
  }

  /* ---- офлайн-треки: веб-часть хранит их в IndexedDB, ExoPlayer умеет только файлы, поэтому кладём копию в кэш ---- */

  private File dir() {
    File d = new File(getContext().getCacheDir(), "alk-dl");
    d.mkdirs();
    return d;
  }

  private static String safe(String n) { return n == null ? "x" : n.replaceAll("[^A-Za-z0-9._-]", "_"); }

  @PluginMethod
  public void cacheHas(PluginCall call) {
    File f = new File(dir(), safe(call.getString("name")));
    JSObject r = new JSObject();
    if (f.isFile() && f.length() > 0) { f.setLastModified(System.currentTimeMillis()); r.put("path", Uri.fromFile(f).toString()); }
    call.resolve(r);
  }

  @PluginMethod
  public void cacheWrite(final PluginCall call) {
    new Thread(() -> {
      try {
        File d = dir();
        File part = new File(d, safe(call.getString("name")) + ".part");
        boolean append = Boolean.TRUE.equals(call.getBoolean("append", false));
        if (!append) prune(d);
        byte[] b = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        try (FileOutputStream o = new FileOutputStream(part, append)) { o.write(b); }
        call.resolve();
      } catch (Throwable e) {
        call.reject(String.valueOf(e.getMessage()));
      }
    }).start();
  }

  @PluginMethod
  public void cacheCommit(PluginCall call) {
    File d = dir();
    String n = safe(call.getString("name"));
    File part = new File(d, n + ".part"), f = new File(d, n);
    if (!part.isFile() || !(f.delete() || !f.exists()) || !part.renameTo(f)) { call.reject("не удалось сохранить файл"); return; }
    JSObject r = new JSObject();
    r.put("path", Uri.fromFile(f).toString());
    call.resolve(r);
  }

  // держим в кэше не больше 30 последних файлов
  private void prune(File d) {
    File[] fs = d.listFiles();
    if (fs == null || fs.length < 30) return;
    Arrays.sort(fs, Comparator.comparingLong(File::lastModified));
    for (int i = 0; i < fs.length - 29; i++) fs[i].delete();
  }

  /* ===== фоновый режим: разрешения, которые приложение просит само ===== */

  private JSObject bgStatus() {
    JSObject r = new JSObject();
    Context c = getContext();
    r.put("notifications", NotificationManagerCompat.from(c).areNotificationsEnabled());
    PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
    r.put("battery", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()));
    return r;
  }

  /** Статус: уведомления разрешены и приложение не ограничено батареей. */
  @PluginMethod
  public void permStatus(PluginCall call) {
    call.resolve(bgStatus());
  }

  /** Системный диалог «Разрешить уведомления» (Android 13+). */
  @PluginMethod
  public void requestNotifications(PluginCall call) {
    if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
      call.resolve(bgStatus());
      return;
    }
    requestPermissionForAlias("notifications", call, "notificationsCallback");
  }

  @PermissionCallback
  private void notificationsCallback(PluginCall call) {
    call.resolve(bgStatus());
  }

  /** Системный диалог «Разрешить работу в фоне без ограничений». */
  @PluginMethod
  public void requestIgnoreBattery(PluginCall call) {
    Activity a = getActivity();
    try {
      Intent i = new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
      i.setData(Uri.parse("package:" + getContext().getPackageName()));
      a.startActivity(i);
    } catch (Exception e) {
      try { a.startActivity(new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } catch (Exception ignored) {}
    }
    call.resolve(bgStatus());
  }

  /** Автозапуск на MIUI/Xiaomi; на других телефонах открывает карточку приложения. */
  @PluginMethod
  public void openAutostart(PluginCall call) {
    Activity a = getActivity();
    try {
      Intent miui = new Intent();
      miui.setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
      a.startActivity(miui);
    } catch (Exception e) {
      try {
        Intent d = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        d.setData(Uri.parse("package:" + getContext().getPackageName()));
        a.startActivity(d);
      } catch (Exception ignored) {}
    }
    call.resolve();
  }
}

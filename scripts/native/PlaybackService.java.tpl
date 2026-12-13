package __PKG__;

import android.content.Intent;
import android.os.Handler;
import android.media.audiofx.BassBoost;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.os.Looper;
import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.ForwardingPlayer;
import androidx.media3.common.Player;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.datasource.ResolvingDataSource;
import java.util.HashMap;
import java.util.Map;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

/**
 * Живёт отдельно от Activity: после смахивания приложения из недавних музыка продолжает играть.
 * Уведомление с кнопками и обложка на экране блокировки создаются Media3 сами из MediaSession.
 */
public class PlaybackService extends MediaSessionService {
  public interface Hook { void onRemote(String action); }

  static volatile float baseVol = 1f;     // громкость, которую задал пользователь (до плавного перехода)
  static volatile int fadeMs = 0;          // 0 = плавные переходы выключены
  static volatile boolean skipSilence = false;
  private final Handler fadeH = new Handler(Looper.getMainLooper());
  private float lastMul = 1f;
  private final Runnable fadeTick = new Runnable() {
    @Override public void run() {
      try {
        ExoPlayer p = exo;
        if (p != null) {
          int f = fadeMs;
          if (f > 0 && p.isPlaying()) {
            long d = p.getDuration(), pos = p.getCurrentPosition();
            float m = 1f;
            if (d > 0 && d != C.TIME_UNSET && d - pos < f) m = Math.min(m, Math.max(0f, (d - pos) / (float) f));
            if (pos < f) m = Math.min(m, Math.max(0.05f, pos / (float) f));
            p.setVolume(baseVol * m);
            lastMul = m;
          } else if (lastMul != 1f) {
            p.setVolume(baseVol);
            lastMul = 1f;
          }
        }
      } catch (Throwable t) { }
      fadeH.postDelayed(this, 200);
    }
  };

  static volatile Hook hook;       // кто слушает кнопки «дальше/назад» (живая веб-часть приложения)
  static ExoPlayer exo;            // доступ из плагина, только главный поток
  static Runnable pending;         // что сделать, как только плеер создан

  private MediaSession session;

  // эффекты живут в сервисе (а не в плагине), иначе они пропадут вместе со страницей
  static Equalizer eq;
  static LoudnessEnhancer loud;
  static int fxSession = -1;

  /** Эквалайзер из 10 полос страницы переносится на полосы системного эквалайзера (по ближайшей частоте). */
  static void applyFx(double[] gains, double[] freqs, double bassDb, double trebleDb, double gainDb) {
    ExoPlayer p = exo;
    if (p == null) return;
    int sid = p.getAudioSessionId();
    if (sid == C.AUDIO_SESSION_ID_UNSET || sid == 0) return;
    try {
      if (eq == null || fxSession != sid) {
        releaseFx();
        eq = new Equalizer(0, sid);
        eq.setEnabled(true);
        try { loud = new LoudnessEnhancer(sid); loud.setEnabled(true); } catch (Throwable t) { loud = null; }
        fxSession = sid;
      }
      short[] r = eq.getBandLevelRange();
      for (short b = 0; b < eq.getNumberOfBands(); b++) {
        double f = eq.getCenterFreq(b) / 1000.0, best = 1e9, g = 0;
        for (int i = 0; i < freqs.length && i < gains.length; i++) {
          double d = Math.abs(Math.log(f / freqs[i]));
          if (d < best) { best = d; g = gains[i]; }
        }
        if (f <= 250) g += bassDb;
        if (f >= 3500) g += trebleDb;
        eq.setBandLevel(b, (short) Math.max(r[0], Math.min(r[1], Math.round(g * 100))));
      }
      if (loud != null) loud.setTargetGain((int) Math.max(0, Math.round(gainDb * 100)));
    } catch (Throwable t) {
      releaseFx();
    }
  }

  static void releaseFx() {
    try { if (eq != null) eq.release(); } catch (Throwable t) { }
    try { if (loud != null) loud.release(); } catch (Throwable t) { }
    eq = null; loud = null; fxSession = -1;
  }

  @Override
  public void onCreate() {
    super.onCreate();
    DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
        .setAllowCrossProtocolRedirects(true)
        .setConnectTimeoutMs(15000)
        .setReadTimeoutMs(20000)
        .setUserAgent("Mozilla/5.0 (Linux; Android 13) AlkonovMusic");
    exo = new ExoPlayer.Builder(this)
        .setMediaSourceFactory(new DefaultMediaSourceFactory(new ResolvingDataSource.Factory(
            new DefaultDataSource.Factory(this, http), spec -> {
              // ссылки googlevideo.com выдаются клиенту Android VR и принимаются только с его User-Agent
              String h = spec.uri.getHost();
              if (h != null && h.contains("googlevideo.com")) {
                Map<String, String> m = new HashMap<>(spec.httpRequestHeaders);
                m.put("User-Agent", "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip");
                return spec.withRequestHeaders(m);
              }
              return spec;
            })))
        .setAudioAttributes(new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
        .setHandleAudioBecomingNoisy(true)
        .setWakeMode(C.WAKE_MODE_NETWORK)
        .build();
    try { exo.setSkipSilenceEnabled(skipSilence); } catch (Throwable t) { }
    fadeH.post(fadeTick);
    session = new MediaSession.Builder(this, new Fwd(exo)).build();
    final android.content.Context app = getApplicationContext();
    exo.addListener(new Player.Listener() {
      @Override public void onIsPlayingChanged(boolean playing) { AlkWidget.refresh(app); }
      @Override public void onMediaMetadataChanged(androidx.media3.common.MediaMetadata m) { AlkWidget.refresh(app); }
      @Override public void onPlaybackStateChanged(int st) { AlkWidget.refresh(app); }
    });
    Runnable p = pending;
    pending = null;
    if (p != null) new Handler(Looper.getMainLooper()).post(p);
  }

  @Nullable
  @Override
  public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
    return session;
  }

  // Смахнули приложение: если музыка играет, сервис живёт дальше, если нет, закрываемся
  @Override
  public void onTaskRemoved(@Nullable Intent rootIntent) {
    ExoPlayer p = exo;
    if (p == null || !p.getPlayWhenReady() || p.getPlaybackState() == Player.STATE_ENDED
        || p.getPlaybackState() == Player.STATE_IDLE) {
      if (p != null) p.pause();
      stopSelf();
    }
  }

  @Override
  public void onDestroy() {
    fadeH.removeCallbacks(fadeTick);
    releaseFx();
    if (session != null) { session.release(); session = null; }
    if (exo != null) { exo.release(); exo = null; }
    AlkWidget.refresh(getApplicationContext());
    super.onDestroy();
  }

  // для кнопок виджета
  static void skipNext() { Fwd.goNext(); }
  static void skipPrev() { Fwd.goPrev(); }

  private static void fire(String a) {
    Hook h = hook;
    if (h != null) h.onRemote(a);
  }

  /** Показывает в уведомлении кнопки «назад/дальше»; очередью занимается веб-часть, поэтому просто сообщаем ей. */
  private static class Fwd extends ForwardingPlayer {
    Fwd(Player p) { super(p); }

    private static boolean ours(int c) {
      return c == COMMAND_SEEK_TO_NEXT || c == COMMAND_SEEK_TO_PREVIOUS
          || c == COMMAND_SEEK_TO_NEXT_MEDIA_ITEM || c == COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM;
    }

    @Override
    public Commands getAvailableCommands() {
      return super.getAvailableCommands().buildUpon()
          .addAll(COMMAND_SEEK_TO_NEXT, COMMAND_SEEK_TO_PREVIOUS,
              COMMAND_SEEK_TO_NEXT_MEDIA_ITEM, COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
          .build();
    }

    @Override public boolean isCommandAvailable(int c) { return ours(c) || super.isCommandAvailable(c); }
    @Override public boolean hasNextMediaItem() { return true; }
    @Override public boolean hasPreviousMediaItem() { return true; }
    // Очередь лежит в самом плеере, поэтому «дальше/назад» работают и когда страница закрыта.
    // Если следующего трека в очереди нет, просим страницу (если она жива) выбрать его сама.
    private static void goNext() {
      ExoPlayer p = exo;
      if (p != null && p.hasNextMediaItem()) p.seekToNextMediaItem();
      else fire("next");
    }

    private static void goPrev() {
      ExoPlayer p = exo;
      if (p == null) return;
      if (p.getCurrentPosition() > 3000) p.seekTo(0);
      else if (p.hasPreviousMediaItem()) p.seekToPreviousMediaItem();
      else if (hook != null) fire("prev");
      else p.seekTo(0);
    }

    @Override public void seekToNext() { goNext(); }
    @Override public void seekToPrevious() { goPrev(); }
    @Override public void seekToNextMediaItem() { goNext(); }
    @Override public void seekToPreviousMediaItem() { goPrev(); }
  }
}

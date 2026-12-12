package __PKG__;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.widget.RemoteViews;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Виджет рабочего стола: что играет и кнопки «назад / пауза / дальше». Работает и когда приложение смахнули. */
public class AlkWidget extends AppWidgetProvider {
  static final String A_PREV = "__PKG__.W_PREV", A_PLAY = "__PKG__.W_PLAY", A_NEXT = "__PKG__.W_NEXT";
  private static Bitmap cover;
  private static String coverUri = "";

  @Override
  public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    render(c, m, ids);
  }

  @Override
  public void onReceive(Context c, Intent i) {
    super.onReceive(c, i);
    String a = i.getAction();
    if (A_PREV.equals(a) || A_PLAY.equals(a) || A_NEXT.equals(a)) handle(c, a);
  }

  private static void handle(Context c, String a) {
    ExoPlayer p = PlaybackService.exo;
    if (p == null || p.getMediaItemCount() == 0) { // плеер не запущен: открываем приложение
      Intent l = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
      if (l != null) { l.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(l); }
      return;
    }
    if (A_PLAY.equals(a)) {
      if (p.getPlayWhenReady() && p.getPlaybackState() != Player.STATE_ENDED) p.pause(); else p.play();
    } else if (A_NEXT.equals(a)) PlaybackService.skipNext();
    else PlaybackService.skipPrev();
    refresh(c);
  }

  /** Перерисовать все виджеты; вызывается сервисом при смене трека и паузе. */
  public static void refresh(Context c) {
    try {
      AppWidgetManager m = AppWidgetManager.getInstance(c);
      int[] ids = m.getAppWidgetIds(new ComponentName(c, AlkWidget.class));
      if (ids != null && ids.length > 0) render(c, m, ids);
    } catch (Throwable t) { }
  }

  private static PendingIntent act(Context c, String a, int code) {
    Intent i = new Intent(c, AlkWidget.class).setAction(a);
    return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  private static void render(final Context c, AppWidgetManager m, int[] ids) {
    RemoteViews rv = new RemoteViews(c.getPackageName(), R.layout.alk_widget);
    String title = "Alkonov music", artist = "Нажми, чтобы открыть";
    boolean playing = false;
    Uri art = null;
    ExoPlayer p = PlaybackService.exo;
    if (p != null && p.getMediaItemCount() > 0) {
      MediaMetadata md = p.getMediaMetadata();
      if (md.title != null) title = md.title.toString();
      artist = md.artist != null ? md.artist.toString() : "";
      art = md.artworkUri;
      playing = p.getPlayWhenReady() && p.getPlaybackState() != Player.STATE_ENDED && p.getPlaybackState() != Player.STATE_IDLE;
    }
    rv.setTextViewText(R.id.w_title, title);
    rv.setTextViewText(R.id.w_artist, artist);
    rv.setImageViewResource(R.id.w_play, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play);
    if (cover != null && art != null && art.toString().equals(coverUri)) rv.setImageViewBitmap(R.id.w_cover, cover);
    else rv.setImageViewResource(R.id.w_cover, c.getApplicationInfo().icon);
    rv.setOnClickPendingIntent(R.id.w_prev, act(c, A_PREV, 1));
    rv.setOnClickPendingIntent(R.id.w_play, act(c, A_PLAY, 2));
    rv.setOnClickPendingIntent(R.id.w_next, act(c, A_NEXT, 3));
    Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
    if (open != null) rv.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 4, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    m.updateAppWidget(ids, rv);

    // обложку грузим в фоне и перерисовываем виджет, когда она готова
    if (art != null && art.getScheme() != null && art.getScheme().startsWith("http") && !art.toString().equals(coverUri)) {
      final String u = art.toString();
      coverUri = u;
      new Thread(() -> {
        try {
          HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
          h.setConnectTimeout(8000);
          h.setReadTimeout(8000);
          try (InputStream in = h.getInputStream()) {
            Bitmap b = BitmapFactory.decodeStream(in);
            if (b != null) {
              cover = Bitmap.createScaledBitmap(b, 160, 160, true);
              refresh(c);
            }
          }
        } catch (Throwable t) { coverUri = ""; }
      }).start();
    }
  }
}

package app.alkonov.music

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import java.net.URL
import kotlin.concurrent.thread
import android.widget.RemoteViews

class PlayerWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = refresh(context)

    companion object {
        @Volatile private var cover: Pair<String, Bitmap>? = null

        fun refresh(c: Context) {
            val v = RemoteViews(c.packageName, R.layout.widget)
            val p = PlaybackService.player
            // сервис может быть выгружен: тогда показываем трек из сохранённой очереди
            val meta = p?.currentMediaItem?.mediaMetadata
                ?: Store.load(c, "queue").getOrNull(Store.prefs(c).getInt("index", 0))?.toItem()?.mediaMetadata
            val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
            v.setTextViewText(R.id.title, meta?.title ?: "Alkonov music")
            v.setTextViewText(R.id.artist, meta?.artist ?: "")
            v.setImageViewResource(R.id.play, if (p?.playWhenReady == true) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play)
            v.setOnClickPendingIntent(R.id.root, open)
            for ((id, action) in listOf(R.id.prev to "prev", R.id.play to "play", R.id.next to "next")) {
                val intent = Intent(c, PlaybackService::class.java).setAction(action)
                val click = when {
                    meta == null -> open
                    p?.playWhenReady == true -> PendingIntent.getService(c, 0, intent, PendingIntent.FLAG_IMMUTABLE)
                    else -> PendingIntent.getForegroundService(c, 0, intent, PendingIntent.FLAG_IMMUTABLE)
                }
                v.setOnClickPendingIntent(id, click)
            }
            val manager = AppWidgetManager.getInstance(c)
            val me = ComponentName(c, PlayerWidget::class.java)
            val art = meta?.artworkUri?.toString()
            val ready = cover?.takeIf { it.first == art }?.second
            if (ready != null) v.setImageViewBitmap(R.id.cover, ready)
            else v.setImageViewResource(R.id.cover, android.R.drawable.ic_media_play)
            manager.updateAppWidget(me, v)
            if (art != null && ready == null) thread {
                runCatching {
                    val full = URL(art).openStream().use { BitmapFactory.decodeStream(it) }
                    cover = art to Bitmap.createScaledBitmap(full, 128, 128, true)
                    Handler(Looper.getMainLooper()).post { refresh(c.applicationContext) }
                }
            }
        }
    }
}

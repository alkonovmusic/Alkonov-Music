package app.alkonov.music

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.ResolvingDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import java.io.IOException
import org.schabi.newpipe.extractor.services.youtube.YoutubeParsingHelper

class PlaybackService : MediaSessionService() {
    companion object { var player: ExoPlayer? = null }

    private var session: MediaSession? = null
    private var failures = 0
    private var errorId: String? = null
    private var errorPosition = 0L

    override fun onCreate() {
        super.onCreate()
        val http = DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true)
        // ссылка на звук берётся в самом плеере: очередь не зависит от того, открыт ли экран
        val source = ResolvingDataSource.Factory(DefaultDataSource.Factory(this, http)) { spec ->
            if (spec.uri.host?.endsWith("youtube.com") != true) spec
            else try {
                stream(spec, YouTube.audioUrl(spec.uri.toString()))
            } catch (e: Exception) {
                throw IOException(e)
            }
        }
        val p = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(this).setDataSourceFactory(source))
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
        p.addListener(object : Player.Listener {
            override fun onEvents(pl: Player, events: Player.Events) {
                if (pl.isPlaying) failures = 0
                PlayerWidget.refresh(this@PlaybackService)
                if (events.containsAny(Player.EVENT_TIMELINE_CHANGED, Player.EVENT_MEDIA_ITEM_TRANSITION) && pl.mediaItemCount > 0) {
                    Store.save(this@PlaybackService, "queue", List(pl.mediaItemCount) { pl.getMediaItemAt(it).toTrack() })
                    Store.prefs(this@PlaybackService).edit().putInt("index", pl.currentMediaItemIndex).apply()
                }
            }
            override fun onPlayerError(error: PlaybackException) {
                YouTube.forget()
                val id = p.currentMediaItem?.mediaId
                val position = p.currentPosition
                // сначала тот же трек с новой ссылкой с того же места, и только потом следующий
                val again = id == errorId && position < errorPosition + 10_000
                errorId = id
                errorPosition = position
                if (++failures > 5) return
                if (again) {
                    Toast.makeText(this@PlaybackService, "Трек не открылся: ${error.errorCodeName}", Toast.LENGTH_LONG).show()
                    if (!p.hasNextMediaItem()) return
                    p.seekToNextMediaItem()
                }
                p.prepare()
                p.play()
            }
        })
        // возвращаем прошлую очередь (без автозапуска)
        val saved = Store.load(this, "queue")
        if (saved.isNotEmpty()) p.setMediaItems(saved.map { it.toItem() }, Store.prefs(this).getInt("index", 0).coerceIn(0, saved.lastIndex), 0L)
        player = p
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        session = MediaSession.Builder(this, p).setSessionActivity(open)
            .setCallback(object : MediaSession.Callback {
                override fun onAddMediaItems(s: MediaSession, c: MediaSession.ControllerInfo, items: MutableList<MediaItem>): ListenableFuture<MutableList<MediaItem>> =
                    Futures.immediateFuture(items.map { it.buildUpon().setUri(it.mediaId).build() }.toMutableList())
            }).build()
        // без этого уведомление и фон не включаются, если сервис запущен из виджета
        session?.let { addSession(it) }
    }

    /** Ссылке YouTube нужен тот же клиент, для которого она выдана, иначе звук обрывается (403). */
    private fun stream(spec: DataSpec, url: String): DataSpec {
        val agent = if (YoutubeParsingHelper.isVisionOsStreamingUrl(url)) YoutubeParsingHelper.getVisionOsUserAgent(null) else UA
        return spec.buildUpon()
            .setUri(Uri.parse(url))
            .setHttpRequestHeaders(mapOf("User-Agent" to agent))
            .setHttpMethod(DataSpec.HTTP_METHOD_POST)
            .setHttpBody(byteArrayOf(0x78, 0))
            .build()
    }

    /** Кнопки виджета приходят прямо в сервис, даже если приложение закрыто. */
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val p = player
        if (p != null && p.mediaItemCount > 0) when (intent?.action) {
            "play" -> if (p.playWhenReady && p.playbackState != Player.STATE_IDLE && p.playbackState != Player.STATE_ENDED) p.pause() else resume(p)
            "next" -> { if (p.hasNextMediaItem()) p.seekToNextMediaItem() else p.seekTo(0, 0L); resume(p) }
            "prev" -> { p.seekToPrevious(); resume(p) }
        }
        return super.onStartCommand(intent, flags, startId)
    }

    private fun resume(p: Player) {
        if (p.playbackState == Player.STATE_ENDED) p.seekToDefaultPosition()
        p.prepare()
        p.play()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo) = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (player?.playWhenReady != true || player?.mediaItemCount == 0) stopSelf()
    }

    override fun onDestroy() {
        session?.release()
        player?.release()
        session = null
        player = null
        PlayerWidget.refresh(this)
        super.onDestroy()
    }
}

package app.alkonov.music

import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import org.schabi.newpipe.extractor.stream.DeliveryMethod
import org.schabi.newpipe.extractor.stream.StreamInfo
import org.schabi.newpipe.extractor.stream.StreamInfoItem
import java.util.concurrent.ConcurrentHashMap

const val UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0"

data class Track(val url: String, val title: String, val artist: String, val art: String?)

object YouTube : Downloader() {
    private val http = OkHttpClient()
    private val cache = ConcurrentHashMap<String, Pair<String, Long>>()

    init { NewPipe.init(this) }

    override fun execute(request: Request): Response {
        val body = request.dataToSend()?.toRequestBody()
        val b = okhttp3.Request.Builder().url(request.url())
            .method(request.httpMethod(), body)
            .header("User-Agent", UA)
        request.headers().forEach { (name, values) ->
            b.removeHeader(name)
            values.forEach { b.addHeader(name, it) }
        }
        http.newCall(b.build()).execute().use {
            return Response(it.code, it.message, it.headers.toMultimap(), it.body?.string() ?: "", it.request.url.toString())
        }
    }

    fun search(query: String): List<Track> {
        val ex = ServiceList.YouTube.getSearchExtractor(query, listOf("music_songs"), "")
        ex.fetchPage()
        return ex.initialPage.items.filterIsInstance<StreamInfoItem>().map {
            Track(it.url, it.name, it.uploaderName ?: "", it.thumbnails.lastOrNull()?.url)
        }
    }

    /** Прямая ссылка на звук. Вызывается плеером прямо перед проигрыванием трека. */
    fun audioUrl(page: String): String {
        cache[page]?.let { if (it.second > System.currentTimeMillis()) return it.first }
        val best = StreamInfo.getInfo(ServiceList.YouTube, page).audioStreams
            .filter { it.isUrl && it.deliveryMethod == DeliveryMethod.PROGRESSIVE_HTTP }
            .maxByOrNull { it.averageBitrate } ?: error("Нет аудиопотока")
        cache[page] = best.content to System.currentTimeMillis() + 3_600_000
        return best.content
    }

    fun forget() = cache.clear()
}

package app.alkonov.music

import android.content.Context
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import org.json.JSONArray
import org.json.JSONObject

/** Всё сохранённое на телефоне: избранное ("fav"), плейлисты ("pl:имя"), очередь ("queue"). */
object Store {
    fun prefs(c: Context) = c.getSharedPreferences("alk", Context.MODE_PRIVATE)

    fun load(c: Context, key: String): List<Track> {
        val a = JSONArray(prefs(c).getString(key, "[]"))
        return List(a.length()) {
            val o = a.getJSONObject(it)
            Track(o.getString("url"), o.getString("title"), o.getString("artist"), o.optString("art").ifEmpty { null })
        }
    }

    fun save(c: Context, key: String, list: List<Track>) {
        val a = JSONArray()
        list.forEach { a.put(JSONObject().put("url", it.url).put("title", it.title).put("artist", it.artist).put("art", it.art ?: "")) }
        prefs(c).edit().putString(key, a.toString()).apply()
    }

    fun names(c: Context): List<String> = prefs(c).all.keys.filter { it.startsWith("pl:") }.map { it.drop(3) }.sorted()
}

fun Track.toItem(): MediaItem = MediaItem.Builder().setMediaId(url).setUri(url).setMediaMetadata(
    MediaMetadata.Builder().setTitle(title).setArtist(artist).setArtworkUri(art?.let(Uri::parse)).build()
).build()

fun MediaItem.toTrack() = Track(mediaId, mediaMetadata.title?.toString() ?: "", mediaMetadata.artist?.toString() ?: "", mediaMetadata.artworkUri?.toString())

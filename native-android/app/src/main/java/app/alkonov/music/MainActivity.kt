package app.alkonov.music

import android.content.ComponentName
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import kotlin.concurrent.thread

class MainActivity : ComponentActivity() {
    private var future: ListenableFuture<MediaController>? = null
    private var player by mutableStateOf<MediaController?>(null)
    private var current by mutableStateOf<Track?>(null)
    private var shuffle by mutableStateOf(false)
    private var repeat by mutableStateOf(false)
    private var saved by mutableIntStateOf(0) // меняется после записи, чтобы экран перечитал списки
    private var playing by mutableStateOf(false)
    private var tracks by mutableStateOf(listOf<Track>())
    private var status by mutableStateOf("Найди трек или исполнителя")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(darkColorScheme(primary = Color.White, onPrimary = Color.Black, background = Color.Black, surface = Color.Black)) {
                Surface(Modifier.fillMaxSize()) { Screen() }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        val f = MediaController.Builder(this, SessionToken(this, ComponentName(this, PlaybackService::class.java))).buildAsync()
        future = f
        f.addListener({
            if (f.isCancelled) return@addListener
            player = f.get().also {
                it.addListener(object : Player.Listener {
                    override fun onEvents(p: Player, events: Player.Events) = sync(p)
                })
                sync(it)
            }
        }, mainExecutor)
    }

    override fun onStop() {
        future?.let { MediaController.releaseFuture(it) }
        player = null
        super.onStop()
    }

    private fun sync(p: Player) {
        current = p.currentMediaItem?.toTrack()
        shuffle = p.shuffleModeEnabled
        repeat = p.repeatMode == Player.REPEAT_MODE_ALL
        playing = p.playWhenReady
    }

    private fun search(q: String) {
        if (q.isBlank()) return
        status = "Ищу…"
        thread {
            val result = runCatching { YouTube.search(q) }
            runOnUiThread {
                result.onSuccess { tracks = it; status = if (it.isEmpty()) "Ничего не нашлось" else "" }
                    .onFailure { status = "Ошибка поиска: ${it.message}" }
            }
        }
    }

    private fun play(list: List<Track>, index: Int) {
        val p = player ?: return
        p.setMediaItems(list.map { it.toItem() }, index, 0L)
        p.prepare()
        p.play()
    }

    private fun toggle(key: String, t: Track) {
        val list = Store.load(this, key)
        Store.save(this, key, if (list.any { it.url == t.url }) list.filter { it.url != t.url } else list + t)
        saved++
    }

    @Composable
    private fun Cover(art: String?, size: Int) = AsyncImage(
        art, null, Modifier.size(size.dp).clip(RoundedCornerShape(10.dp)).background(Color(0xFF17171A)),
        contentScale = ContentScale.Crop
    )

    @Composable
    private fun Screen() {
        var query by remember { mutableStateOf("") }
        var tab by remember { mutableIntStateOf(0) }
        var playlist by remember { mutableStateOf<String?>(null) }
        var adding by remember { mutableStateOf<Track?>(null) }
        var name by remember { mutableStateOf("") }
        val favorites = remember(saved) { Store.load(this, "fav") }
        val names = remember(saved) { Store.names(this) }
        val list = when {
            tab == 0 -> tracks
            tab == 1 -> favorites
            else -> playlist?.let { remember(it, saved) { Store.load(this, "pl:$it") } } ?: emptyList()
        }
        Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp)) {
            Text("Alkonov music", Modifier.padding(vertical = 12.dp), fontSize = 26.sp, fontWeight = FontWeight.Black)
            TabRow(tab, containerColor = Color.Black) {
                listOf("Поиск", "Избранное", "Плейлисты").forEachIndexed { i, label ->
                    Tab(tab == i, { tab = i; playlist = null }, text = { Text(label) })
                }
            }
            if (tab == 0) {
                OutlinedTextField(
                    query, { query = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true,
                    label = { Text("Трек или исполнитель") },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { search(query) })
                )
                if (status.isNotEmpty()) Text(status, Modifier.padding(top = 12.dp), color = Color.Gray)
            }
            LazyColumn(Modifier.weight(1f)) {
                if (tab == 2 && playlist == null) {
                    if (names.isEmpty()) item { Text("Нажми + у трека, чтобы создать плейлист", Modifier.padding(top = 16.dp), color = Color.Gray) }
                    items(names.size) { i ->
                        Text(names[i], Modifier.fillMaxWidth().clickable { playlist = names[i] }.padding(vertical = 16.dp), fontSize = 18.sp)
                    }
                }
                playlist?.let { open ->
                    item {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            TextButton({ playlist = null }) { Text("← $open") }
                            Spacer(Modifier.weight(1f))
                            TextButton({ Store.prefs(this@MainActivity).edit().remove("pl:$open").apply(); playlist = null; saved++ }) { Text("Удалить плейлист") }
                        }
                    }
                }
                itemsIndexed(list) { i, t ->
                    Row(Modifier.fillMaxWidth().clickable { play(list, i) }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Cover(t.art, 48)
                        Column(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                            Text(t.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(t.artist, color = Color.Gray, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 13.sp)
                        }
                        TextButton({ toggle("fav", t) }) { Text(if (favorites.any { it.url == t.url }) "♥" else "♡", fontSize = 20.sp) }
                        TextButton({ playlist?.let { toggle("pl:$it", t) } ?: run { adding = t } }) { Text(if (playlist != null) "✕" else "+", fontSize = 20.sp) }
                    }
                }
            }
            current?.let { Mini(it) }
        }
        adding?.let { t ->
            AlertDialog(
                onDismissRequest = { adding = null },
                title = { Text("В плейлист") },
                text = {
                    Column {
                        names.forEach { n -> TextButton({ if (Store.load(this@MainActivity, "pl:$n").none { it.url == t.url }) toggle("pl:$n", t); adding = null }) { Text(n) } }
                        OutlinedTextField(name, { name = it }, label = { Text("Новый плейлист") }, singleLine = true)
                    }
                },
                confirmButton = {
                    TextButton({
                        val n = name.trim()
                        if (n.isNotEmpty()) { if (Store.load(this@MainActivity, "pl:$n").none { it.url == t.url }) toggle("pl:$n", t); adding = null; name = "" }
                    }) { Text("Создать") }
                }
            )
        }
    }

    @Composable
    private fun Mini(t: Track) {
        var position by remember { mutableFloatStateOf(0f) }
        var dragging by remember { mutableStateOf(false) }
        LaunchedEffect(t.url) {
            while (true) {
                player?.let { if (!dragging) position = if (it.duration > 0) it.currentPosition.toFloat() / it.duration else 0f }
                delay(500)
            }
        }
        Column(Modifier.padding(vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Cover(t.art, 52)
                Column(Modifier.padding(start = 10.dp)) {
                    Text(t.title, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.Bold)
                    Text(t.artist, maxLines = 1, color = Color.Gray)
                }
            }
            Slider(position, { dragging = true; position = it }, onValueChangeFinished = {
                player?.let { if (it.duration > 0) it.seekTo((position * it.duration).toLong()) }
                dragging = false
            })
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                TextButton({ player?.let { it.shuffleModeEnabled = !it.shuffleModeEnabled } }) { Text("⇄", color = if (shuffle) Color.White else Color.Gray, fontSize = 20.sp) }
                TextButton({ player?.seekToPrevious() }) { Text("⏮", fontSize = 20.sp) }
                Button({ player?.let { if (it.playWhenReady) it.pause() else { it.prepare(); it.play() } } }) { Text(if (playing) "❚❚" else "▶") }
                TextButton({ player?.seekToNext() }) { Text("⏭", fontSize = 20.sp) }
                TextButton({ player?.let { it.repeatMode = if (it.repeatMode == Player.REPEAT_MODE_ALL) Player.REPEAT_MODE_OFF else Player.REPEAT_MODE_ALL } }) { Text("↻", color = if (repeat) Color.White else Color.Gray, fontSize = 20.sp) }
            }
        }
    }
}

package dev.spoor.app

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * The form opens inside the app. The user reaches it by sharing a link, opening a link
 * with the app, entering a URL, or browsing and pressing "Fill this form".
 * The page is reviewed on the site itself; the bar at the bottom carries approval.
 */
class MainActivity : AppCompatActivity(), EngineHost.PageChannel {

    private lateinit var site: WebView
    private lateinit var urlBar: EditText
    private lateinit var bar: LinearLayout
    private lateinit var barText: TextView
    private lateinit var approve: Button
    private lateinit var stop: Button
    private lateinit var engine: EngineHost
    private lateinit var dialogs: Dialogs
    private val main = Handler(Looper.getMainLooper())
    private var pageLoaded = false
    private var seq = 0

    /** Single-use tokens that let the page agent fetch one file the engine attaches. */
    private val fileTokens = mutableMapOf<String, Uri>()
    private var chooserCallback: ValueCallback<Array<Uri>>? = null
    private val chooser = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        chooserCallback?.onReceiveValue(uri?.let { arrayOf(it) } ?: emptyArray())
        chooserCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val top = LinearLayout(this)
        urlBar = EditText(this).apply { hint = "Job application link"; setSingleLine() }
        val go = Button(this).apply { text = "Go"; setOnClickListener { open(urlBar.text.toString()) } }
        val fill = Button(this).apply { text = "Fill this form"; setOnClickListener { startFill() } }
        val info = Button(this).apply { text = "Me"; setOnClickListener { startActivity(Intent(this@MainActivity, DashboardActivity::class.java)) } }
        top.addView(urlBar, LinearLayout.LayoutParams(0, -2, 1f)); top.addView(go); top.addView(fill); top.addView(info)

        site = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String) {
                    urlBar.setText(url)
                    installAgent { pageLoaded = true }
                }
                override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) { pageLoaded = false }
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (request.url.host != "spoor.files") return null
                    val uri = synchronized(fileTokens) { fileTokens.remove(request.url.lastPathSegment) } ?: return null
                    val stream = contentResolver.openInputStream(uri) ?: return null
                    return WebResourceResponse(contentResolver.getType(uri) ?: "application/octet-stream", null, stream).apply {
                        responseHeaders = mapOf("Access-Control-Allow-Origin" to "*")
                    }
                }
            }
            // The user signs in and picks files on the site themselves; Spoor never stores passwords.
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                    chooserCallback = cb
                    chooser.launch(arrayOf("*/*"))
                    return true
                }
            }
        }

        bar = LinearLayout(this).apply { visibility = View.GONE; setPadding(16, 8, 16, 8) }
        barText = TextView(this)
        approve = Button(this).apply { text = "Approve" }
        stop = Button(this).apply { text = "Stop" }
        bar.addView(barText, LinearLayout.LayoutParams(0, -2, 1f)); bar.addView(stop); bar.addView(approve)

        root.addView(top)
        root.addView(site, LinearLayout.LayoutParams(-1, 0, 1f))
        root.addView(bar)
        setContentView(root)

        dialogs = Dialogs(this, this)
        engine = EngineHost(this, this, dialogs)
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        val link = when (intent?.action) {
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)?.let { Regex("https?://\\S+").find(it)?.value }
            Intent.ACTION_VIEW -> intent.dataString
            else -> null
        } ?: return
        open(link)
        // Instant use from the share sheet: start filling as soon as the form has loaded.
        afterLoad { startFill() }
    }

    private fun open(url: String) {
        val u = if (url.startsWith("http")) url else "https://$url"
        site.loadUrl(u)
    }

    private fun afterLoad(action: () -> Unit) {
        if (pageLoaded) action() else main.postDelayed({ afterLoad(action) }, 200)
    }

    private fun startFill() = engine.fill { result ->
        bar.visibility = View.GONE
        Toast.makeText(this, if (result.contains("submitted")) "Application submitted" else "Stopped", Toast.LENGTH_SHORT).show()
    }

    private fun installAgent(done: () -> Unit) {
        val js = assets.open("spoor-engine.js").bufferedReader().use { it.readText() }
        site.evaluateJavascript(
            "$js;SpoorHost.installPageAgent(async f => { const r = await fetch(f.uri); return new File([await r.blob()], f.name, { type: f.mime }); });" +
                "window.__spoorResults = {}; true"
        ) { done() }
    }

    // ---- EngineHost.PageChannel ----

    override fun call(method: String, args: JSONArray, done: (String) -> Unit) {
        if (method == "setFile") {
            val file = args.getJSONObject(1)
            val token = UUID.randomUUID().toString()
            synchronized(fileTokens) { fileTokens[token] = Uri.parse(file.getString("uri")) }
            file.put("uri", "https://spoor.files/$token")
        }
        val id = ++seq
        val argList = (0 until args.length()).joinToString(",") { JSONObject.wrap(args.get(it)).toString() }
        site.evaluateJavascript(
            "(async () => { try { const r = await window.__spoorPage.$method($argList); window.__spoorResults[$id] = JSON.stringify(r === undefined ? null : r); }" +
                " catch (e) { window.__spoorResults[$id] = 'null'; } })(); true", null
        )
        poll(id, done)
    }

    private fun poll(id: Int, done: (String) -> Unit) {
        site.evaluateJavascript("(() => { const r = window.__spoorResults && window.__spoorResults[$id]; if (r !== undefined) delete window.__spoorResults[$id]; return r; })()") { raw ->
            if (raw == null || raw == "null" || raw == "undefined") main.postDelayed({ if (pageLoaded) poll(id, done) else afterLoad { done("null") } }, 50)
            else done(JSONArray("[$raw]").getString(0))
        }
    }

    override fun settle(done: () -> Unit) = main.postDelayed({ afterLoad(done) }, 300).let { }

    // ---- Approval bar, used by Dialogs ----

    fun showApproval(label: String, onAnswer: (Boolean) -> Unit) {
        barText.text = "Review this page on the site, then approve \"$label\"."
        bar.visibility = View.VISIBLE
        approve.setOnClickListener { bar.visibility = View.GONE; onAnswer(true) }
        stop.setOnClickListener { bar.visibility = View.GONE; onAnswer(false) }
    }

    fun showWaiting(text: String, onContinue: (Boolean) -> Unit) {
        barText.text = text
        bar.visibility = View.VISIBLE
        approve.text = "Continue"
        approve.setOnClickListener { approve.text = "Approve"; bar.visibility = View.GONE; onContinue(true) }
        stop.setOnClickListener { approve.text = "Approve"; bar.visibility = View.GONE; onContinue(false) }
    }

    fun openDashboard(meaning: String) =
        startActivity(Intent(this, DashboardActivity::class.java).putExtra("meaning", meaning))
}

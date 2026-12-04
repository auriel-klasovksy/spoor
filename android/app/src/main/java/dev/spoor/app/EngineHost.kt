package dev.spoor.app

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Hosts the shared TypeScript engine in an invisible, long-lived web view so a fill
 * session survives the site's page loads. The engine reaches the site's web view only
 * through [PageChannel], and the user only through [UiChannel].
 */
class EngineHost(context: Context, private val page: PageChannel, private val ui: UiChannel) {

    interface PageChannel {
        /** Runs a page-agent method in the site's web view; calls back with the JSON result. */
        fun call(method: String, args: JSONArray, done: (String) -> Unit)
        /** Calls back once the site's page has loaded and the agent is installed. */
        fun settle(done: () -> Unit)
    }

    interface UiChannel {
        /** Shows the user what the engine asks; calls back with the JSON answer. */
        fun ask(method: String, args: JSONArray, done: (String) -> Unit)
    }

    private val main = Handler(Looper.getMainLooper())
    private val storeDir = File(context.filesDir, "spoor").apply { mkdirs() }
    private var ready = false
    private val queued = mutableListOf<String>()

    @SuppressLint("SetJavaScriptEnabled")
    val webView: WebView = WebView(context).apply {
        settings.javaScriptEnabled = true
        settings.allowFileAccess = false
        addJavascriptInterface(Bridge(), "SpoorNative")
        webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                ready = true
                queued.forEach { view.evaluateJavascript(it, null) }
                queued.clear()
            }
        }
        loadUrl("file:///android_asset/engine.html")
    }

    fun eval(js: String) = main.post { if (ready) webView.evaluateJavascript(js, null) else queued.add(js) }

    /** Starts filling the form open in the site's web view. */
    fun fill(onDone: (String) -> Unit) {
        doneCallback = onDone
        eval("SpoorHost.fill().then(r => SpoorNative.finished(r))")
    }

    private var doneCallback: ((String) -> Unit)? = null

    private fun resolve(id: Int, json: String) = eval("SpoorHost.resolve($id, ${JSONObject.quote(json)})")

    inner class Bridge {
        // Storage lives in app-private files, which Android's native backup includes.
        @JavascriptInterface
        fun storageGet(key: String): String? = File(storeDir, safe(key)).takeIf { it.exists() }?.readText()

        @JavascriptInterface
        fun storageSet(key: String, value: String) = File(storeDir, safe(key)).writeText(value)

        @JavascriptInterface
        fun request(id: Int, channel: String, method: String, argsJson: String) {
            val args = JSONArray(argsJson)
            main.post {
                when (channel) {
                    "page" -> page.call(method, args) { resolve(id, it) }
                    "settle" -> page.settle { resolve(id, "") }
                    else -> ui.ask(method, args) { resolve(id, it) }
                }
            }
        }

        @JavascriptInterface
        fun finished(result: String) = main.post { doneCallback?.invoke(result) }
    }

    private fun safe(key: String) = key.replace(Regex("[^A-Za-z0-9._-]"), "_")
}

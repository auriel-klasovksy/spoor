package dev.spoor.app

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONArray
import org.json.JSONObject

/** The dashboard: the shared dashboard page, running on the same engine and storage. */
class DashboardActivity : AppCompatActivity(), EngineHost.PageChannel, EngineHost.UiChannel {

    private lateinit var engine: EngineHost
    private var pending: ((String) -> Unit)? = null

    private val picker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        val done = pending ?: return@registerForActivityResult
        pending = null
        if (uri == null) return@registerForActivityResult done("null")
        contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        val name = contentResolver.query(uri, null, null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(c.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)) else null
        } ?: "file"
        done(JSONObject().put("name", name).put("mime", contentResolver.getType(uri) ?: "application/octet-stream").put("uri", uri.toString()).toString())
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        engine = EngineHost(this, this, this)
        setContentView(engine.webView)
        val meaning = intent.getStringExtra("meaning").orEmpty()
        engine.webView.loadUrl("file:///android_asset/dashboard.html?meaning=" + Uri.encode(meaning))
    }

    override fun ask(method: String, args: JSONArray, done: (String) -> Unit) {
        if (method == "pickFile") {
            pending = done
            picker.launch(arrayOf("application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "*/*"))
        } else done("null")
    }

    override fun call(method: String, args: JSONArray, done: (String) -> Unit) = done("null")
    override fun settle(done: () -> Unit) = done()
}

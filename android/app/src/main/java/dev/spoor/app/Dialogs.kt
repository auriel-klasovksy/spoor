package dev.spoor.app

import android.content.Context
import android.widget.EditText
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import org.json.JSONArray
import org.json.JSONObject

/** The few moments the engine needs the user, as native dialogs. */
class Dialogs(private val context: Context, private val activity: MainActivity) : EngineHost.UiChannel {

    private fun dialog(title: String, message: String? = null) =
        AlertDialog.Builder(context).setTitle(title).apply { if (message != null) setMessage(message) }.setCancelable(false)

    private fun quote(s: String?) = if (s == null) "null" else JSONObject.quote(s)

    override fun ask(method: String, args: JSONArray, done: (String) -> Unit) {
        when (method) {
            "approvePage" -> activity.showApproval(args.getJSONObject(0).getString("label")) { done(it.toString()) }

            "signIn" -> activity.showWaiting("Sign in on the site yourself, then continue.") { done(it.toString()) }

            "flagField" -> {
                val f = args.getJSONObject(0).getJSONObject("locator").getString("label")
                val why = when (args.getString(1)) {
                    "sensitive-missing" -> "Spoor never guesses this. Please answer it on the page."
                    "unsure-option" -> "Spoor is not sure which option fits. Please choose it on the page."
                    else -> "Please fill this on the page; Spoor will learn it."
                }
                Toast.makeText(context, "$f: $why", Toast.LENGTH_LONG).show()
                done("null")
            }

            "proposeValue" -> {
                val label = args.getJSONObject(0).getJSONObject("locator").getString("label")
                val value = args.getString(1)
                val sensitive = args.getBoolean(2)
                val options = if (sensitive) arrayOf("Use it", "Always use this", "Always use all sensitive answers", "Don't use it", "Fix it in my information")
                else arrayOf("Use it", "Always use saved answers", "Don't use it", "Fix it in my information")
                val answers = if (sensitive) arrayOf("accept", "always", "always-all-sensitive", "reject", "correct")
                else arrayOf("accept", "always", "reject", "correct")
                dialog("$label\n\n\"$value\"").setItems(options) { _, i -> done(quote(answers[i])) }.show()
            }

            "chooseGuess" -> {
                val label = args.getJSONObject(0).getJSONObject("locator").getString("label")
                val guesses = args.getJSONArray(1).let { a -> Array(a.length()) { a.getString(it) } }
                dialog(label).setItems(guesses) { _, i -> done(quote(guesses[i])) }
                    .setNegativeButton("None of these") { _, _ -> done("null") }.show()
            }

            "askField" -> {
                val f = args.getJSONObject(0).getJSONObject("locator").getString("label")
                val candidates = args.getJSONArray(1)
                val labels = Array(candidates.length()) { candidates.getJSONObject(it).getString("label") } + "Something new…"
                dialog("What does \"$f\" ask for?").setItems(labels) { _, i ->
                    if (i < candidates.length()) done(JSONObject().put("meaning", candidates.getJSONObject(i).getString("id")).toString())
                    else {
                        val input = EditText(context).apply { setText(f) }
                        dialog("Name it").setView(input).setPositiveButton("OK") { _, _ ->
                            done(JSONObject().put("newMeaning", JSONObject().put("label", input.text.toString()).put("kind", "fact")).toString())
                        }.show()
                    }
                }.setNegativeButton("I don't know") { _, _ -> done("null") }.show()
            }

            "askStep" -> {
                val controls = args.getJSONArray(0)
                val labels = Array(controls.length()) { controls.getJSONObject(it).getString("label") }
                dialog("Which button leads on?").setItems(labels) { _, i ->
                    val c = controls.getJSONObject(i)
                    dialog("Does it submit the application?").setPositiveButton("Yes, it submits") { _, _ -> done(c.put("kind", "submit").toString()) }
                        .setNegativeButton("No, it goes on") { _, _ -> done(c.put("kind", "next").toString()) }.show()
                }.setNegativeButton("Cancel") { _, _ -> done("null") }.show()
            }

            "askSensitivity" -> {
                val suggestion = if (args.isNull(1)) "" else if (args.getBoolean(1)) " (suggested: sensitive)" else " (suggested: not sensitive)"
                dialog("Is \"${args.getString(0)}\" sensitive?$suggestion", "Spoor never guesses sensitive answers.")
                    .setPositiveButton("Sensitive") { _, _ -> done("true") }
                    .setNegativeButton("Not sensitive") { _, _ -> done("false") }.show()
            }

            "confirmProfile" -> {
                val items = args.getJSONArray(0)
                val labels = Array(items.length()) { items.getJSONObject(it).let { o -> "${o.getString("label")}: ${o.getString("value")}" } }
                val checked = BooleanArray(items.length()) { true }
                dialog("Save to your information?").setMultiChoiceItems(labels, checked) { _, i, c -> checked[i] = c }
                    .setPositiveButton("Save") { _, _ ->
                        done(JSONArray((0 until items.length()).filter { checked[it] }.map { items.getJSONObject(it).getString("meaning") }).toString())
                    }.setNegativeButton("Don't save") { _, _ -> done("[]") }.show()
            }

            "onFailure" -> {
                val info = args.getJSONObject(0)
                val modelLabel = if (info.getBoolean("hasModel")) "Let a language model try again" else "Choose a language model and try"
                dialog("Spoor couldn't work out this page", "Fields already filled are kept.")
                    .setItems(arrayOf(modelLabel, "Fill this page myself", "Stop")) { _, i -> done(quote(arrayOf("model", "manual", "stop")[i])) }.show()
            }

            "chooseModel" -> dialog("Language model")
                .setItems(arrayOf("The project's model server", "My own provider (set it up in Me)", "Not now")) { _, i ->
                    when (i) {
                        0 -> done("""{"kind":"project"}""")
                        1 -> { activity.openDashboard(""); done("null") }
                        else -> done("null")
                    }
                }.show()

            "offerReport" -> {
                val r = args.getJSONObject(0)
                val note = EditText(context).apply { hint = "Anything to add? (optional)" }
                dialog("Report this failure?", "${r.getString("company")} — ${r.getString("url")}").setView(note)
                    .setPositiveButton("Send report") { _, _ -> done(JSONObject().put("send", true).put("note", note.text.toString()).toString()) }
                    .setNegativeButton("No thanks") { _, _ -> done("""{"send":false}""") }.show()
            }

            "askSubmissionConfirmed" -> dialog("Did the site confirm your application?")
                .setPositiveButton("Yes") { _, _ -> done("true") }.setNegativeButton("No") { _, _ -> done("false") }.show()

            "askContribute" -> dialog("Share what Spoor learned?", "Only how the form works is shared, never your information.")
                .setPositiveButton("Share") { _, _ -> done("true") }.setNegativeButton("Not now") { _, _ -> done("false") }.show()

            "openDashboard" -> { activity.openDashboard(args.optString(0)); done("null") }

            else -> done("null")
        }
    }
}

# POP decisions: implementation 1

The strict-mode divergences (DIV-1 to DIV-9) were resolved in the documents with this implementation's choices. Matches are ranked by fields filled, then evidence of success; device-learned workflows rank like any other (workflows).

Built from every `Type: POP Intent` document in `pop/` (product, fill-experience, workflows, field-understanding, answers, trust, shared-knowledge). Mode: implement. There was no existing code.

Layout:

- `engine/src/`: the shared TypeScript engine (commitment: one engine in TypeScript). It covers the case-based reasoning cycle, field understanding with on-device embeddings, answers, trust, shared knowledge and the fill session.
- `engine/ui/dashboard.html`: the dashboard, shared by every host.
- `engine/src/host.ts`: the bridge to native hosts. The engine runs in its own long-lived JS context, and a small page agent runs in the site's web view.
- `android/`: the Kotlin Android host (commitments: native apps host the engine, and the prototype is Android). It has the share-sheet and open-with intent filters, the in-app browser, the approval bar, native dialogs and the dashboard.
- `server/server.ts`: the project's server. It takes contributions (with a workflow-safety check), reports and UX data, and relays model requests without storing them.
- `shared-repo/`: the seed of the public shared repository (meanings, workflows, sub-workflows).
- `test/`, `demo/`: a fake multi-page applicant tracking system on a DOM shim, a scripted user, tests and a narrated demo.

## Product decisions I had to make

1. **Which saved values are asked about before reuse.** answers: "By default, Spoor asks before reusing a saved answer." I applied this to answer-bank entries and, through trust's own setting, to every saved sensitive value. Confirmed profile facts (email, name and so on) and attached files are filled without asking, because the user already confirmed them when they entered the profile. Alternative: ask before every saved value, including profile facts.
2. **Profile or answer bank.** answers: "Any new information requires the user's confirmation before it enters the profile. Answers to recurring questions enter the answer bank without it." The split is drawn by the meaning's kind. `fact` meanings go to the profile (approving the page confirms them, per answers), `answer` meanings go to the bank, and `file` meanings are attachments. A new meaning created from a textarea is an `answer`, from a file input a `file`, and from anything else a `fact`. A fact the user corrected on the page is updated when the page is approved. Alternative: decide case by case with a model.
3. **What counts as an "uncertain value".** answers: "Some fields have no single right answer, such as free-text questions or values that vary widely…" Ranked guesses are offered for `answer`-kind meanings that have no saved answer, and only when a model is available. If a saved answer exists, it is proposed and no guesses are offered. Alternative: always offer guesses for free text, with the saved answer as one of them.
4. **Missing non-sensitive information.** answers: "On the first form, the user fills in the form itself, and Spoor learns from it." A field Spoor has no value for is flagged, and the user fills it on the site. Its value is read when the user approves the page. Alternative: ask for the value in a Spoor prompt, which would be "a form of its own".
5. **What "the page is where it expects" means.** workflows, Retrieve: "A workflow matches when the page and the way to the next page are where it expects." A workflow matches when it has the same applicant tracking system, its way-on control is present (similar label, or the same kind of step), and at least one of its fields is on the page. URLs are not compared, so that workflows are never tied to a company. Alternative: compare URL path patterns.
6. **Identifying the applicant tracking system.** Absent. Known hosts (greenhouse.io, lever.co, ashbyhq.com, workable, smartrecruiters, myworkdayjobs and others) map to a system name. Any other site is its own system, keyed by host name. Alternative: detect systems from page markup.
7. **When "a replay cannot complete the page".** workflows, Reuse. A replay fails when the page refuses one of its writes, for example when an option it would select is missing. A field left empty because the user has no value for it is not a replay failure. Alternative: also count site validation errors after approval.
8. **What is kept on failure.** fill-experience: "keeping fields already filled from a matching workflow but filling nothing else." Fields filled by the replayed workflow or by a known sub-workflow are kept (fill-experience now says so). Fields field understanding would fill are left empty.
9. **When a failure is counted and offered for reporting.** fill-experience: "Whichever they choose, the failure is counted and offered for reporting." This happens once per failed page, after the user's choice, and also when the choice is to stop. If a model retry fails again, the failure is not counted a second time.
10. **Filling a failed page manually when the way on is unknown.** Absent. Spoor asks the user which control leads on, then still waits for approval and presses it itself, so the page can be learned. Fields the user filled are identified on a best-effort basis, at a lower similarity bar. Anything still unknown gets a new meaning, and the user decides whether it is sensitive. Alternative: let the user press the site's button and learn no workflow.
11. **Partial successes in evidence of success.** shared-knowledge lists success, partial success and failure but does not weight them. In the Wilson score, a partial success counts as half a success. Ratings are recorded when each page is approved, not only after the submission is confirmed. Alternative: count a partial success as a failure, or rate only confirmed runs.
12. **Detecting that "the site confirmed the submission".** workflows, Retain. After a submit step, the page text is checked for typical confirmation wording ("thank you for applying", "application received", and similar). If none is found, the user is asked. Alternative: always ask, or never retain without the wording.
13. **Sign-in pages.** trust: "The user signs in and creates site accounts themselves." A page with a password field is not filled or learned. Spoor tells the user to sign in on the site and waits for them to continue.
14. **Where sensitive reuse is approved.** trust: "the user can approve reuse for each piece of information or for all sensitive information at once". This can be done from the reuse prompt ("Always use this", "Always use all sensitive answers") and from the dashboard.
15. **Correcting a bad proposal.** answers: "reach it by correcting a bad proposal while filling". The reuse prompt has a "Fix it in my information" option. It opens the dashboard at that piece of information and leaves the field empty on the page.
16. **The default language model.** answers, Writing, stage 1: "the project provides a model server". New installs default to the project's relay server. Users can switch to their own OpenAI-compatible provider or to no model. The project server's URL and the shared repository's URL are not in the documents, so `https://spoor-project.invalid` and `https://raw.githubusercontent.com/spoor-project/spoor-workflows/main` are placeholders that settings and environment variables override.
17. **What models are given.** Absent. To understand fields, a model gets only structure: labels, field names, options, control texts, the meaning catalog and the descriptions of matching workflows. To write guesses, it also gets the job page's title and URL and the user's non-sensitive profile. Sensitive information is never sent to a model.
18. **When new meanings are "equivalent".** answers: "Equivalent new meanings from different users are merged when contributed". On the server, two meanings are equivalent when they have the same kind and near-identical labels (embedding similarity of 0.85 or more). The incoming meaning's id is renamed to the existing one in the contributed workflows.
19. **How sub-workflows arise.** workflows: "Workflows may be composed of smaller sub-workflows… A sub-workflow learned once is reused wherever it appears." When a page is retained, a field group on it (a fieldset or section) whose fields already appear in another workflow becomes a sub-workflow. Known sub-workflows cover matching field groups on any site before field understanding runs. Repeated entries ("add another work experience") get no special handling. Alternative: let a model propose sub-workflows.
20. **What a partially covered page learns.** workflows, Retain: "every page Spoor worked out… becomes a new workflow beside the existing ones; nothing is replaced". The new workflow covers the whole page, both the matched fields and the new ones, and the old one stays.
21. **Pages without fields** (for example a job posting with an "Apply" button) are treated like any page. Spoor finds the way on, and the user approves before Spoor leaves. On such a page an "Apply" button is a way on, not a submission, unless it also says submit, send, complete or finish.
22. **Share sheet.** product: "the user shares a link and Spoor fills the form". A shared or opened link starts filling as soon as the page has loaded. Entered URLs and in-app browsing wait for "Fill this form".
23. **The company named in failure reports and counts.** shared-knowledge allows naming it. It is taken from the page title (for example "Job Application for Engineer at Acme" gives "Acme"), and the host is used when the title gives nothing.

## Deferred intent I stubbed

- **Resume reader** (answers): not built.
- **Paid subscription, and when the project's model server is retired** (answers): not built. The model setting is `project` / `custom` / `none`, and the relay's address is configurable.
- **Finding jobs, forms outside job applications, and the order in which systems are supported** (product): not built. The engine has nothing system-specific beyond the host-to-system map.
- **Serving AI assistants, and its MCP commitment** (product): not built. Nothing in the engine prevents it.
- **Blanket approval** (trust): not built. Every page and the submission need approval.
- **Refining approval for steps that change the site** (trust): every step (next, save, submit) needs approval.
- **Replay as code or data** (workflows, left to implementation): replays are data the engine interprets (fields to meanings, plus the way on). This makes workflow safety a structural check.
- **How contributors are approved after development** (shared-knowledge): the server takes `SPOOR_DEVELOPMENT` (default `true`, so every user is approved). With `false`, contributions go to `.server-data/pending/` for the maintainer.
- **How often contributions are proposed, and whether each asks permission** (shared-knowledge): the simplest permission-based option. After every confirmed run that learned something, the user is asked once whether to share.
- **Legal review before UX data collection begins** (shared-knowledge): `UX_DATA_COLLECTION_ENABLED = false` in `engine/src/shared.ts`. Failure counts and ratings are recorded on the device but not sent until this is switched on. The user's opt-out toggle is already in the dashboard and stops even local recording.
- **What happens when the project's server stops** (shared-knowledge): the repository URL (for a fork) and the server URL are user settings.
- **Forgetting** (workflows, left to implementation): a workflow is forgotten once it has at least 8 rated runs and the upper Wilson bound of its success rate falls below 0.35. This applies on the device and in the shared repository.
- **Native iOS host in Swift** (product commitment): not built, because the prototype is Android. The engine bridge (`engine/src/host.ts`) is host-neutral.
- **Trademark check of the name** (product): not an implementation matter.

## Conflicts

- **UX data timing.** shared-knowledge says failures "are counted automatically, much like crash reporting", and also defers "A legal review of UX data collection, before it begins". Failure counts are UX data. I resolved this by counting on the device and not sending anything until the review (see above).
- **Revise input.** workflows, Reuse says "Whatever the replays leave unfilled goes on to Revise, with their descriptions as hints". Revise says "Whatever the best match does not cover". field-understanding says the model is given "the descriptions of every matching workflow". I took the field set from the best match that replayed successfully, and passed every matching workflow's description to the model.
- **Not verified on a device.** The Android host (`android/`) could not be compiled here because no Android SDK is available. It follows the commitments but has not been tested on a device. The engine, server and dashboard logic are covered by the Node tests.
- No conflicts with existing code (there was none).

## How to run

```sh
npm install
npm test          # builds and runs the engine and server tests (13 tests)
npm run demo      # narrated walk-through: first application learns, second replays without a model
npm run build     # builds the engine bundle and dashboard into android/app/src/main/assets
npm run server    # project server on :8787 (env: SPOOR_REPO_DIR, SPOOR_DATA_DIR, SPOOR_DEVELOPMENT,
                  #   SPOOR_MODEL_URL, SPOOR_MODEL_KEY, SPOOR_MODEL for the model relay)
```

Android, on a machine with the Android SDK: run `npm run build`, then open `android/` in Android Studio, or run `gradle :app:assembleDebug` there.

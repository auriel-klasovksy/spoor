Type: POP Intent

Product

Spoor is an agent that fills repetitive forms on the user's behalf.

Its main goal is to let a language model generate reusable scripts that fill job applications (see workflows). Everything else serves that goal by making Spoor pleasant and safe to use.

It begins with job applications, because that is where the repetition hurts most and where its creator is currently applying. Finding jobs for people may follow later; it is deferred and should not shape the first version.

Spoor is local-first and is built to remain sustainable as a small, persistent side project. Everything that can run on the user's device does. What it learns about websites is shared openly (see shared-knowledge).

Spoor must stay useful after its creator stops supporting it. With only the shared repository it works without a language model provider; users can point it at a fork of that repository and at a model provider of their choice (see shared-knowledge, answers).

---

Core ideas

- Use from the phone is quick: on a form, the user presses Spoor's button, and once Spoor is its own app, sharing a link is enough (see fill-experience).
- Spoor learns how each site's forms work, not just who the user is (see workflows).
- Nothing is submitted without the user's approval (see trust).
- The cost of intelligence falls over time, because known workflows replay without a model (see workflows).
- Spoor can also serve existing AI assistants, so an assistant could search for jobs and then apply through Spoor.

---

Scope

For now, Spoor fills only job application forms, on any site that has one; companies that share an applicant tracking system share its workflows (see workflows).

Deferred:

- finding jobs for people
- forms outside job applications
- the order in which applicant tracking systems are supported, beyond starting with the simplest ones
- iOS
- serving AI assistants, which is a high priority; there, approval and any other required interaction happen through widgets

---

Name

Spoor is the trail an animal leaves behind, which hunters read to follow it. Every confirmed submission leaves a trail that the next user follows.

The name should pass a trademark check before it is relied on.

---

Implementation commitments

- One shared engine, written in TypeScript, fills forms on every platform. Reason: the same engine can later power browser extensions, and a single implementation cannot drift between platforms.
- The prototype runs on Android. Reason: the creator's own phone, which they are applying to jobs with, is Android.
- On Android, Spoor runs first as a Firefox extension, and later as its own app built on GeckoView, Firefox's engine, with the same extension built in. Reason: filling other sites' forms needs a real browser's extension powers, such as running inside embedded frames, which Android's WebView does not give an app; the first real application failed on exactly that. A GeckoView app keeps those powers while making Spoor an ordinary app with its own place in the share sheet. A Chromium fork was rejected as too costly to maintain, and a remote browser as breaking local-first. Reconsider if a control test on real application forms shows the extension cannot work them.
- Once serving AI assistants is built, Spoor is available to them through MCP. Reason: MCP is how existing AI systems use plugins, so Spoor can become part of them.

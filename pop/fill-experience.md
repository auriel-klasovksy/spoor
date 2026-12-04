Type: POP Intent

Fill Experience

The user reaches a form by sharing a link to the app, opening a link with it, entering a URL, or browsing inside the app and pressing a button. The form opens inside the app.

Most of the time, Spoor fills it by replaying a known workflow for the site (see workflows). On a first visit, Spoor works out the form as described in field-understanding. Values it cannot fill confidently are offered as described in answers.

The user then reviews the form and approves it before it is submitted (see trust).

---

Failure

When a known workflow no longer matches the page, Spoor stops rather than filling anything.

If the failure is systemic and a language model is available, Spoor first tries to fix the workflow itself, at least once (see workflows). A failure is systemic when, for example, the same workflow fails for several users or the page's structure has clearly changed; implementation may refine this.

Otherwise, or if that fails, Spoor flags it and the user decides how to handle it:

- let a language model try to fix the workflow (see workflows)
- fill the page manually
- report the broken workflow (see shared-knowledge)

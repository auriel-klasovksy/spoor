Type: POP Intent

Fill Experience

The user reaches a form by sharing a link to the app, opening a link with it, entering a URL, or browsing inside the app and pressing a button. The form opens inside the app.

Most of the time, Spoor fills each page by replaying a known workflow for it (see workflows). Pages it has not seen are worked out as described in field-understanding. Values it cannot fill confidently are offered as described in answers.

The user then reviews the form and approves it before it is submitted (see trust).

---

Failure

A page fails when part of it is covered by no workflow and Spoor cannot work that part out (see workflows, field-understanding). Spoor then stops there and flags it, keeping fields already filled from a matching workflow or sub-workflow but filling nothing else. The user decides how to handle it:

- let the agent try again, or choose a language model first if none is set up (see answers)
- fill the page manually

Whichever they choose, the failure is counted and offered for reporting as shared-knowledge describes.

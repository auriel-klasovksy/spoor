Type: POP Intent

Trust

Every submission requires the user's approval: a single action after reviewing the filled form.

The user also approves each page before Spoor leaves it, whether by moving to the next page or by another step that changes something on the site, such as saving it. The user reviews each page on the site itself, so Spoor needs no form display of its own. Steps that only reach the form, such as pressing "Apply" on a job posting, need no approval. Refining approval for steps that change the site is deferred until Spoor has other users.

Blanket approval, where Spoor submits without asking, is deferred. It will be considered only after about a year of data shows it to be the better way.

---

Accounts

Most applications need no login, but some require one. The user signs in and creates site accounts themselves; Spoor never stores site passwords.

---

Sensitive fields

Spoor never guesses, and never offers ranked guesses for, sensitive questions such as work authorization, visa sponsorship, demographic and equal-opportunity questions, or criminal record. The user has the final say on what is sensitive: they can mark any meaning sensitive or not in the dashboard, and their preference overrides everything else. Otherwise Spoor relies on what it already knows locally: first the workflow's record of which fields are sensitive, then the meaning's own sensitivity (see answers). For a field that matches no known meaning, the user decides, with a language model's suggestion when one is available (see answers). The user's decisions stay on the device, and workflows they contribute record them, marking each field as sensitive or not.

Answers to sensitive questions come only from information the user has provided. If that information is missing, or Spoor could not identify the question confidently, it leaves the field empty and points the user to it on the site. Reusing a saved sensitive answer has its own setting, separate from other answers (see answers): by default Spoor asks, and the user can approve reuse for each piece of information or for all sensitive information at once.

---

Workflow safety

A workflow, whatever its source, can never send the user's information anywhere other than the form being filled, and can never submit without approval. The same holds for the scripts the agent writes and for the agent itself (see field-understanding).

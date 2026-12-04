Type: POP Intent

Workflows

A workflow is Spoor's knowledge of how to complete an application on one applicant tracking system: which pages appear, in what order, which fields they contain, and which piece of the user's information belongs in each field. Variations of individual companies are layered on top of it.

Workflows describe structure only. They refer to the user's information by its meaning (see answers), never by value, so a workflow learned from one user works for everyone.

Workflows may be composed of smaller sub-workflows, such as uploading a CV or adding a work experience entry. A sub-workflow learned once is reused wherever it appears.

What a workflow may never do, whatever its source, is owned by trust.

---

Two forms of the same workflow

Every workflow exists in two forms:

- a replay, which completes the form directly and quickly without any model
- a short plain-language description, which a language model uses to repair the workflow when its replay fails, or to use it as part of another workflow

Before replaying, Spoor confirms that the page still matches what the workflow expects. A mismatch is a failure (see fill-experience).

---

Learning

Spoor learns new workflows, and repairs broken ones, from successful runs only. A run is successful when the user approved it and the site confirmed the submission.

This includes runs the user filled by hand. Spoor learns both the workflow and the user's information from them; the information stays on the device (see answers).

A workflow learned or repaired on a device is used on that device right away, ahead of the shared version. It reaches other users only through shared-knowledge.

The approach follows Agent Workflow Memory (Wang et al., 2024).

---

Deferred

- Whether a replay is code or data that the engine interprets. Implementation should choose whichever is easier within the limits above, and may find better ideas.

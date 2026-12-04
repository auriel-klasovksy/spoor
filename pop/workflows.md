Type: POP Intent

Workflows

Spoor learns how forms work the way case-based reasoning does: it remembers pages it has completed and reuses the closest one when it meets a page again (Aamodt & Plaza, 1994). Agent Workflow Memory applies the same idea to web agents (Wang et al., 2024).

A workflow is Spoor's knowledge of how to fill one page of an application: which fields it contains, which piece of the user's information belongs in each, which fields are sensitive (see trust), the steps that reach them, such as pressing "Apply" or entering an embedded frame, and the way to the next page. An application is simply the pages a run meets, in order. Any site with a job application gets workflows. Each workflow belongs to an applicant tracking system, and companies that use the same system share its workflows; a company's own application form counts as a system of its own. A company's variation is just more pages; workflows are never tied to a company.

Workflows describe structure only. They refer to the user's information by its meaning (see answers), never by value, so a workflow learned from one user works for everyone.

Workflows may be composed of smaller sub-workflows, such as uploading a CV or adding a work experience entry. A sub-workflow learned once is reused wherever it appears.

What a workflow may never do, whatever its source, is owned by trust.

---

Two forms of the same workflow

Every workflow exists in two forms:

- a replay: a script the agent writes, which repeats its steps and fills the page directly and quickly without any model
- a short plain-language description, which the agent uses when it works out a page (see field-understanding), or to use it as part of another workflow

---

The cycle

For each page, Spoor follows the four steps of case-based reasoning:

1. **Retrieve.** Find the known workflows of the page's applicant tracking system that match the page. A workflow matches when the page and the way to the next page are where it expects. Fields the page lacks do not matter, and a reworded label on a recognizably identical field is still the same field.
2. **Reuse.** Replay the best match. Matches are ranked by how many of the page's fields they fill, then by evidence of success (see shared-knowledge). A workflow learned on the device is ranked like any other. If a replay cannot complete the page, that counts against the workflow and Spoor tries the next match.
3. **Revise.** Whatever the replays leave unfilled is new: a page nothing matches, or fields no replay knows. The agent works it out as field-understanding describes.
4. **Retain.** After a successful run, every page the agent wrote a replay for, whether it worked the page out or learned it from the user (see field-understanding), becomes a new workflow beside the existing ones; nothing is replaced. A run is successful when the user approved it and the site confirmed the submission; if Spoor cannot tell whether the site confirmed it, it asks the user. The user's information learned along the way stays on the device (see answers).

A workflow learned on a device is used there right away. It reaches other users only through shared-knowledge. A workflow learned from a page the user filled by hand may be imperfect, since Spoor may not reliably identify the fields the user filled; its ratings show how well it does.

Workflows that keep doing badly are eventually forgotten, so the library does not fill up with poor or outdated pages (Smyth & Keane, 1995). When to forget is left to implementation.

---

Implementation commitments

- A replay is a script written by the agent. Reason: generating reusable scripts is Spoor's main goal (see product).
- Workflows follow case-based reasoning. Reason: it is a simple, standard, research-grounded structure that is easy to understand and explain, and it replaced a growing pile of special-case rules. Reconsider it if the cycle starts needing exceptions of its own.

---

References

- Aamodt, A. and Plaza, E. (1994). Case-Based Reasoning: Foundational Issues, Methodological Variations, and System Approaches. AI Communications, 7(1), 39–59.
- Smyth, B. and Keane, M. T. (1995). Remembering To Forget: A Competence-Preserving Case Deletion Policy for Case-Based Reasoning Systems. Proceedings of IJCAI-95.
- Wang, Z. Z., Mao, J., Fried, D. and Neubig, G. (2024). Agent Workflow Memory. arXiv:2409.07429.

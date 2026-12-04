# Spoor

Spoor is a local-first agent that fills repetitive online forms for you. It starts with job applications.

Open a job application on your phone, press Spoor's button, and Spoor fills it in and waits for your approval. Nothing is submitted until you approve it.

> **Status:** prototype. The engine, the project server and an Android host are derived from the intent documents; see [POP-DECISIONS.md](POP-DECISIONS.md) for how to run them and the decisions the implementation had to make.

## How it works

- **It learns how sites work, not just who you are.** Spoor remembers how to fill each page of an application: what each field asks for and how to reach the next page. These *workflows* refer to your information by meaning, such as "email" or "most recent employer", and never by value. That means a workflow learned from one person works for everyone.
- **Known pages replay without AI.** Spoor follows the case-based reasoning cycle ([Aamodt & Plaza, 1994](https://doi.org/10.3233/AIC-1994-7104)): for each page it retrieves the closest known workflow, replays it, works out anything new, and keeps what it learned. Every workflow has a fast replay that needs no language model, plus a plain-language description a model can use when a page is new or has changed. A page nobody has seen is worked out by an agent acting on the page; its steps become a workflow that every user then replays without AI. Each confirmed submission makes the next one cheaper. The approach follows [Agent Workflow Memory](https://arxiv.org/abs/2409.07429) (Wang et al., 2024).
- **Workflows are shared openly, your information is not.** Workflows learned from confirmed submissions go to a public repository that anyone can use or contribute to, without an account. Your profile, CVs and saved answers stay on your device.
- **You stay in control.**
  - You review and approve each page on the site itself before Spoor moves on or submits.
  - Spoor never stores site passwords.
  - Spoor never guesses sensitive answers such as work authorization, visa sponsorship, demographics or criminal record.
- **It's built to outlast its creator.** With only the shared repository, Spoor works without any model provider. You can point it at your own fork and at any model provider you choose.

The name comes from tracking: *spoor* is the trail an animal leaves behind, which hunters read to follow it. Every confirmed submission leaves a trail for the next user to follow.

## Design documents

Spoor is specified using [POP](https://github.com/auriel-klasovksy/pop-capability) (Prompt Oriented Programming), a documentation framework for intent alignment. In POP, a set of human-readable intent documents is the software's source of truth, and the implementation is derived from them. When Spoor's behavior needs to change, these documents change first, and the code follows.

The intent documents are in [`pop/`](pop/):

| Document | What it covers |
| --- | --- |
| [product](pop/product.md) | What Spoor is, its scope, and the core technical commitments |
| [fill-experience](pop/fill-experience.md) | How a user reaches a form, and what happens when filling fails |
| [workflows](pop/workflows.md) | How Spoor remembers, reuses and learns page workflows (case-based reasoning) |
| [field-understanding](pop/field-understanding.md) | How Spoor works out a page or field it has never seen before |
| [answers](pop/answers.md) | The user's information, the answer bank, and uncertain values |
| [trust](pop/trust.md) | Approval, accounts, sensitive fields and workflow safety |
| [shared-knowledge](pop/shared-knowledge.md) | The public workflow repository, contributions, reports and ratings |

## Planned architecture

- A single form-filling engine in TypeScript, shared by every platform.
- On Android, first a Firefox extension, then an app built on GeckoView (Firefox's engine) with the same extension inside, so Spoor gets its own place in the share sheet. Android's WebView can't reach forms inside embedded frames, which is where many applications live.
- An MCP server, so that AI assistants can apply through Spoor, once serving them is built.

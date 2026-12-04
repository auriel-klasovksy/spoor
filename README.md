# Spoor

Spoor is a local-first agent that fills repetitive online forms for you. It starts with job applications.

Share a job link from your phone, and Spoor opens the form, fills it in and waits for your approval. Nothing is submitted until you approve it.

> **Status:** prototype. The engine, the project server and an Android host are derived from the intent documents; see [POP-DECISIONS.md](POP-DECISIONS.md) for how to run them and the decisions the implementation had to make.

## How it works

- **It learns how sites work, not just who you are.** Spoor learns how each applicant tracking system's forms work: which pages appear, in what order, and what each field asks for. These *workflows* refer to your information by meaning, such as "email" or "most recent employer", and never by value. That means a workflow learned from one person works for everyone.
- **Known forms replay without AI.** Every workflow has a fast replay that needs no language model, plus a plain-language description that a model can use to repair the workflow when a site changes. Each confirmed submission makes the next one cheaper. The approach follows [Agent Workflow Memory](https://arxiv.org/abs/2409.07429) (Wang et al., 2024).
- **Workflows are shared openly, your information is not.** Workflows learned from confirmed submissions go to a public repository that anyone can use or contribute to, without an account. Your profile, CVs and saved answers stay on your device.
- **You stay in control.**
  - Every submission needs your approval.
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
| [workflows](pop/workflows.md) | How Spoor learns, replays and repairs a site's forms |
| [field-understanding](pop/field-understanding.md) | How Spoor works out a form it has never seen before |
| [answers](pop/answers.md) | The user's information, the answer bank, and uncertain values |
| [trust](pop/trust.md) | Approval, accounts, sensitive fields and workflow safety |
| [shared-knowledge](pop/shared-knowledge.md) | The public workflow repository, contributions, reports and ratings |

## Planned architecture

- A single form-filling engine in TypeScript, shared by every platform.
- Native apps that host the engine: Kotlin on Android (likely first) and Swift on iOS. Instant use from the phone's share sheet is a requirement.
- An MCP server, so that AI assistants can apply through Spoor.

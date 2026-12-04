Type: POP Intent

Answers

Spoor keeps the user's information on the user's device: their profile, their files such as CVs and cover letters, and an answer bank of the responses they have given to recurring questions.

If the platform offers a native backup, Spoor's information is included in it. Spoor builds no backup of its own.

This document owns the meanings by which that information is known, such as "email" or "most recent employer". Workflows refer to the user's information only through these meanings. New meanings can be added through the shared repository (see shared-knowledge).

---

Dashboard

The user manages all of their information in a dashboard. They can open it directly, or reach it by correcting a bad proposal while filling a form; the second is expected to be the common path.

---

Building the profile

The profile grows from what the user does. On the first form, the user fills in their own information, and Spoor learns it.

Any new information requires the user's confirmation before it enters the profile.

Deferred

- A resume reader that proposes profile information from the user's CV. Its proposals follow the same confirmation rule.

---

Reusing answers

By default, Spoor asks before reusing a saved answer. The user can switch this to always accept.

---

Uncertain values

Some fields have no single right answer, such as free-text questions or values that vary widely between applications.

For these, Spoor uses a language model to offer three to five ranked guesses that differ meaningfully from each other, presented together so the user can pick one quickly. The user's choice is added to the answer bank.

Fields that must never be guessed are owned by trust.

---

Writing

Writing free-form answers requires a language model. Access to one is offered in stages:

1. At first, the project provides a model server to get things going.
2. Users may then use the model provider of their choice.
3. A paid subscription may also be offered.

The project never stores user data. Its server only passes requests on to the model provider, and its code is public so anyone can check it.

Deferred

- Subscription pricing and what it includes.
- When the project's own model server is retired.

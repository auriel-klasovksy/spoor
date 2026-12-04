Type: POP Intent

Answers

Spoor keeps the user's information on the user's device: their profile, their files such as CVs and cover letters, and an answer bank of the responses they have given to recurring questions.

If the platform offers a native backup, Spoor's information is included in it. Spoor builds no backup of its own.

This document owns the meanings by which that information is known, such as "email" or "most recent employer". Every meaning says whether it is sensitive, as "visa sponsorship" is (see trust), and whether it is profile information, a file, or an answer to a recurring question. A new meaning for a free-text field is an answer; any other new meaning is profile information or a file. Workflows refer to the user's information only through these meanings.

New meanings can be added through the shared repository (see shared-knowledge). A field that matches no known meaning gets a new one on the device, shared when a workflow that uses it is contributed. Equivalent new meanings from different users are merged when contributed; if they disagree on sensitivity, the merged meaning is sensitive.

---

Dashboard

The user manages all of their information in a dashboard, including editing saved answers. They can open it directly, or reach it by correcting a bad proposal while filling a form; the second is expected to be the common path.

---

Building the profile

The profile grows from what the user does, which is also how onboarding works. On the first form, the user fills in the form itself, and Spoor learns from it. Spoor has no form of its own for the user to fill: its goal is to help users fill forms, not to give them more forms to fill.

Any new information requires the user's confirmation before it enters the profile. Approving a page confirms whatever the user entered on it by hand, whether they filled all of it or only part, even if the site later rejects the submission. Answers to recurring questions enter the answer bank without it.

Deferred

- A resume reader that proposes profile information from the user's CV. Its proposals follow the same confirmation rule.

---

Reusing answers

By default, Spoor asks before reusing a saved answer from the answer bank. The user can switch this to always accept. Profile information and files are filled without asking, since the user already confirmed them. Each file meaning holds one file. Sensitive answers have their own setting (see trust).

---

Uncertain values

Some fields have no single right answer, such as free-text questions or values that vary widely between applications.

For these, Spoor uses a language model to offer three to five ranked guesses that differ meaningfully from each other, presented together so the user can pick one quickly. To write them, the model may be given the user's non-sensitive information; sensitive information never goes to any model (see trust). This differs from the agent that works out pages, which never sees the user's information because what it writes is shared (see field-understanding). If a saved answer exists, Spoor proposes it instead of guessing. If the model cannot produce three, Spoor shows the ones it has. The user's choice is added to the answer bank.

Fields that must never be guessed are owned by trust.

---

Language models

Writing free-form answers, and the agent that works out new pages (see field-understanding), require a language model. Access to one is offered in stages:

1. At first, the project provides a model server to get things going, and Spoor uses it by default.
2. Users may then use the model provider of their choice.
3. A paid subscription may also be offered.

The project never stores user data. Its server only passes requests on to the model provider, and its code is public so anyone can check it.

Deferred

- Subscription pricing and what it includes.
- When the project's own model server is retired.

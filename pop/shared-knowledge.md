Type: POP Intent

Shared Knowledge

Workflows learned from confirmed submissions are shared with all users. The shared repository is everything Spoor needs to run without a model.

Anyone can use shared workflows, contribute workflows, and report broken ones without an account. Contributions and reports go to a server the project hosts, because both should be as easy as possible.

Shared knowledge contains workflow structure and the meanings it refers to (see answers), never the user's information.

---

Contributions

Contributions come from confirmed submissions. They are checked before acceptance, so a mistaken or malicious workflow cannot silently reach other users. A contribution is accepted automatically once its evidence of success is strong enough (see Ratings); the rest wait for the maintainer's review.

Users can point Spoor at a fork instead of the project's repository.

---

Reports

Missing a report is costly. A failed replay is detected by Spoor itself, so failures are counted automatically, much like crash reporting. When one happens, the user is offered a one-tap report with the details already filled in, to which they can add anything.

---

Ratings

Users are never asked to rate a workflow. Its rating is inferred from what happens when it runs:

- approved without changes: success
- approved after the user corrected fields: partial success
- broken: failure

When several versions of a workflow compete, such as an accepted one and new contributions, the one with the strongest evidence of success is used. A version with a short perfect record ranks below one with a long, nearly perfect record.

A version learned or repaired on the user's device still comes first on that device (see workflows).

Automatic failure counts and ratings are UX data and follow its opt-out.

---

UX data

Spoor collects UX data to improve the product. It never includes the user's information. Users can opt out with a toggle that is easy to find.

---

Implementation commitments

- The shared knowledge is a public GitHub repository. Reason: it keeps the project sustainable and survives the maintainer leaving.
- Evidence of success is measured by the Wilson score lower bound. Reason: it is a tried and tested way to rank by success rate that stays fair when there is little evidence.

---

Deferred

- The score a contribution needs to be accepted automatically.
- How often contributions are proposed, and whether each asks the user's permission. An occasional, permission-based contribution is one possibility. Whatever is chosen should settle whether a contribution may reveal which company the user applied to.
- A legal review of UX data collection, before it begins.
- What happens to contributions and reports once the project's server stops. Until then, users can fork the repository and report some other way. A proper solution should be in place before the project is abandoned.

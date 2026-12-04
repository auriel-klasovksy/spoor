Type: POP Intent

Shared Knowledge

Workflows learned from confirmed submissions are shared with all users. The shared repository is everything Spoor needs to run without a model.

Anyone can use shared workflows, contribute workflows, and report broken ones without an account. Contributions and reports go to a server the project hosts, because both should be as easy as possible.

Shared knowledge contains workflows (see workflows) and the meanings they refer to (see answers), never the user's information.

---

Contributions

Contributions come from confirmed submissions. Every contribution must pass workflow safety (see trust) before it is accepted. Contributions from approved contributors are then accepted automatically; the rest wait for the maintainer's review. While Spoor is in development, every user is an approved contributor. A mistaken workflow that gets through loses to better ones as its ratings come in, and is eventually forgotten (see workflows).

Users can point Spoor at a fork instead of the project's repository.

---

Reports

Missing a report is costly. A failure (see fill-experience) is detected by Spoor itself, so failures are counted automatically, much like crash reporting. When one happens, the user is offered a one-tap report with the details already filled in, to which they can add anything.

For now, reports and failure counts may name the company whose form failed. This may be removed later for privacy.

---

Ratings

Users are never asked to rate a workflow. Its rating is inferred from what happens when it runs:

- approved without changes: success
- approved after the user corrected fields: partial success
- its replay could not complete the page: failure

Evidence of success decides between workflows that match a page equally well, such as an accepted one and new contributions (see workflows). A workflow with a short perfect record ranks below one with a long, nearly perfect record.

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

- How contributors are approved once development ends, given that contributing needs no account.
- How often contributions are proposed, and whether each asks the user's permission. An occasional, permission-based contribution is one possibility. Until this is decided, Spoor asks the user once after each confirmed run that learned something.
- A legal review of UX data collection, before it begins.
- What happens to contributions and reports once the project's server stops. Until then, users can fork the repository and report some other way. A proper solution should be in place before the project is abandoned.

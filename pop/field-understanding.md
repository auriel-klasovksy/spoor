Type: POP Intent

Field Understanding

When Spoor meets a form it has no workflow for, it works out what each field asks for and connects it to the meaning of the user's information (see answers).

Understanding runs on the user's device.

When Spoor cannot identify a field confidently, it asks the user what the field is. What it learns this way is structure only; the field's value belongs to answers.

What Spoor understands is provisional until a successful run makes it part of a workflow (see workflows).

---

Implementation commitments

- Fields are identified with on-device embeddings. Reason: identifying field names is a matching problem that local models handle well, which keeps this work private and free of cost.

Type: POP Intent

Field Understanding

When no known workflow covers a page, or a matched page has fields its workflow does not know (see workflows), Spoor works out what each field asks for and connects it to the meaning of the user's information, or to a new meaning if none fits (see answers).

Understanding runs on the user's device first: there Spoor finds a page's form, its fields, which of them no workflow covers, and the way to the next page.

Whatever the device cannot work out confidently, a language model tries if one is available. It is given the descriptions of every matching workflow (see workflows), and may combine them or reuse one as it is. If there is no model, or it is not confident either, Spoor asks the user what a field is. Spoor cannot work out a page when neither the device nor a model can find the form or the way to the next page, or when the user does not say what a field is. What it learns this way is structure only; the field's value belongs to answers.

What Spoor understands is provisional until a successful run makes it part of a workflow (see workflows).

---

Implementation commitments

- Fields are identified with on-device embeddings. Reason: identifying field names is a matching problem that local models handle well, which keeps most of this work private and free of cost. A language model handles only what the device cannot identify.

Type: POP Intent

Field Understanding

When no known workflow covers a page, or a matched page has fields its workflow does not know (see workflows), an agent works it out: a language model that acts on the page itself. It finds the application form wherever the site puts it, such as inside an embedded frame or behind an "Apply" button. It works out what each field asks for and connects it to the meaning of the user's information, or to a new meaning if none fits (see answers). And it finds the way to the next page. It is given the descriptions of every matching workflow (see workflows), and may combine them or reuse one as it is.

The agent works with the page's structure and with meanings, never with the user's information: Spoor fills the values on the device (see answers, trust). The steps the agent takes are recorded, so the way it found becomes part of a workflow and no one needs the agent for that page again.

The device recognises and replays what is already known, and fills the user's information. It does not decide alone on a page no workflow covers.

If the agent is not confident what a field is, Spoor asks the user. Without a model, Spoor can only replay known workflows. Spoor cannot work out a page when the agent cannot find the form or the way to the next page, or when the user does not say what a field is. What it learns this way is structure only; the field's value belongs to answers.

What Spoor understands is provisional until a successful run makes it part of a workflow (see workflows).

---

Implementation commitments

- Pages no workflow covers are worked out by an agent acting on the page, not by rules on the device. Reason: an agent can overcome hurdles no fixed rule anticipates, and since what it learns is shared, each new page is worked out once and then reused by every user. Rules on the device were confidently wrong on the first real application, learning a newsletter signup instead of the application form.
- Known pages and fields are recognised with on-device embeddings. Reason: recognising a page or field already seen is a matching problem that local models handle well, which keeps replays private and free of cost.

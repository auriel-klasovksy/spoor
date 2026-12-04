Type: POP Intent

Field Understanding

When no known workflow covers a page, or a matched page has fields its workflow does not know (see workflows), an agent works it out: a language model that acts on the page itself. It finds the application form wherever the site puts it, such as inside an embedded frame or behind an "Apply" button. It works out what each field asks for and connects it to the meaning of the user's information, or to a new meaning if none fits (see answers). And it finds the way to the next page. It is given the descriptions of every matching workflow, or on a page nothing matches, those of workflows for the same applicant tracking system (see workflows), and may combine them or reuse one as it is.

The agent's steps are Spoor's steps: leaving the page or changing something on the site needs the user's approval like any other (see trust). The agent never sees the user's information: values in the page's fields are hidden from it, whoever filled them, and Spoor fills the values on the device (see answers). From what it learns, the agent writes the page's replay (see workflows), so no one needs the agent for that page again.

A field the agent cannot identify confidently is left for the user to fill on the site. When the user fills fields by hand, or completes a page the agent could not, the agent afterwards works out what each field means and writes the replay from the steps the user took, so the page still becomes a workflow. A page fails only when the agent cannot find its form or the way to the next page (see fill-experience).

Without a model, Spoor replays known workflows and learns the user's information for fields it recognises, but learns no new workflows.

What Spoor understands is provisional until a successful run makes it part of a workflow (see workflows).

---

Implementation commitments

- Pages no workflow covers are worked out by an agent acting on the page, not by rules on the device. Reason: an agent can overcome hurdles no fixed rule anticipates, and since what it learns is shared, each new page is worked out once and then reused by every user. Rules on the device were confidently wrong on the first real application, learning a newsletter signup instead of the application form.
- Known pages and fields are recognised with on-device embeddings. Reason: recognising a page or field already seen is a matching problem that local models handle well, which keeps replays private and free of cost.

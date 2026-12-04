# Spoor shared workflows

The seed of the public repository of shared knowledge. It holds structure only, never anyone's information:

- `meanings.json`: the meanings workflows refer to.
- `workflows.json`: page workflows learned from confirmed submissions, with their aggregated ratings.
- `sub-workflows.json`: reusable groups of fields.

Spoor reads these files from `<repositoryUrl>/<file>` (by default the raw GitHub URL of the project's repository). Point Spoor at a fork to use it instead. The project's server writes accepted contributions here; the operator publishes the result to GitHub.

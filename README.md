# gitlabels

> This action configures labels in a repository based on **labels.json** file.


## Usage

Basic usage of the **gitlabels** action. The `GITHUB_TOKEN` token must
be passed as environment variable.

```yaml
steps:
- uses: actions/checkout@v6
- uses: gitlabels/gitlabels@v2
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

The action requires the `issues: write` permission when using the `GITHUB_TOKEN` token.

```yaml
name: labels

permissions:
  contents: read
  issues: write

jobs:
  labels:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: gitlabels/gitlabels@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```


## labels.json format

The action reads label definitions from `.github/labels.json` in the checked-out
repository. If the file does not exist, the action does nothing and succeeds.

The file must contain a JSON array of label objects:

```json
[
  {
    "name": "bug",
    "color": "#d73a4a",
    "description": "Something isn't working"
  },
  {
    "name": "enhancement",
    "color": "a2eeef",
    "description": "New feature or request"
  },
  {
    "name": "question",
    "color": "d876e3"
  }
]
```

| Field         | Required | Description |
|---------------|----------|-------------|
| `name`        | yes      | Label name. |
| `color`       | yes      | Hex color code (e.g. `d73a4a`). A leading `#` is optional and is stripped. |
| `description` | no       | Short label description. |

How labels are synced:

- A label that already exists in the repository is **updated** (color and
  description). Names are matched case-insensitively, so changing only the
  letter case in `labels.json` renames the existing label.
- A label that does not exist yet is **created**.
- Labels that exist in the repository but are not listed in `labels.json` are
  **left untouched** – the action never deletes labels.


## License

Source code is licensed under the [MIT License](LICENSE).

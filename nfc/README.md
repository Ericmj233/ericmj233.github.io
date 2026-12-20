# NFC route protection

Use `nfc/release/` as the organized source for public web files. The Pages workflow deploys the contents of that folder as the domain root, preserving a simple one-segment NFC path such as `https://ericmj233.github.io/m616tsghypk/` even though the source is nested in the repository. The current development format is a six-character family code plus a five-character item code.

The current stage is intentionally `development`. `routes-dev.json` is editable; it maps each opaque 11-character path to one style. The route directories live in `nfc/release/<slug>/`. The obsolete NetEase redirect pages have been removed.

## Freeze a release later

Only when requested, switch `routes-release.json` to `released` and enter the issued path-to-style pairs in its append-only mappings. Then require pull requests and the route validation check on main, and disallow force pushes and deletion. This check is advisory until the branch rules are enabled. Keep a backup. GitHub Pages, the account, and domain hosting remain dependencies.

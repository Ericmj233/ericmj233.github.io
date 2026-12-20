# NFC route protection

`routes-dev.json` is the editable development map. Each public address is one opaque 10-character path made from the shared 5-character family code and a distinct 5-character item code. Public routes are generated as top-level directories in the site repository.

The current stage is intentionally `development`. You can edit or regenerate mappings while the tags have not been finalized. Old `/nfc/marvel/01/` through `/12/` pages remain in place.

## Freeze a release later

1. Confirm the player version and NFC URLs, then switch `routes-release.json` from `development` to `released` and copy every issued slug-to-item mapping into its `mappings` object. Keep the ledger entries permanently, including when a song or page changes.
2. Open a pull request. The `Validate NFC routes` workflow checks that every released address still exists and points to the same item.
3. In GitHub repository Settings, add a `main` branch ruleset that requires pull requests and the `Validate NFC routes / validate` status check, and disallows force pushes and branch deletion. Enable it only after the release map is frozen so development remains flexible.
4. Keep a repository backup. GitHub Pages and the GitHub account remain dependencies. A custom domain and independent backup can reduce platform dependency later.

A route is an opaque identifier, not a secret or an access-control mechanism. Do not put personal data in route mappings. Issued links should be treated as permanent public identifiers. This workflow protects accidental deletion/remapping only when its check is required by a `main` branch ruleset.

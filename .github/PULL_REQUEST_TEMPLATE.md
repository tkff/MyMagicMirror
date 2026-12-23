# Pull request

Thanks for contributing to MyMagicMirror.

Before you open the pull request:

1. Base it on `develop` (not `master`).
2. Say what the change does. Link a related issue with `Fixes #<number>` when there is one.
3. Run `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py -v`.
4. Run Prettier if you touched formatted files (`npm run lint:prettier`).
5. Add an **Unreleased** note in `CHANGELOG.md`.
6. Do not include API keys, `config/config.js`, or `data/layouts/active.json`.

Update the branch from current `develop` if the base has moved.

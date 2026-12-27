# Contributing to MyMagicMirror

Thanks for helping with MyMagicMirror. The working name in git stays MyMagicMirror until a public product name is chosen.

## Branches

| Ref                     | Meaning                                                                                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `develop`               | Day-to-day product branch. Branch from here and open PRs here                                            |
| Annotated tags `v0.2.x` | What operators pin on a wall                                                                             |
| `master`                | Old MagicMirror 2.32. Do not open product PRs against `master`, and do not merge `develop` onto `master` |

Live releases are annotated tags on `develop`. `scripts/release-to-master.sh` refuses to run while `master` is still the old MagicMirror line.

## Run it locally

Contributors work on `develop`:

```bash
git clone https://github.com/tkff/MyMagicMirror.git
cd MyMagicMirror
git checkout develop
npm ci
cp config/config.js.sample config/config.js
npm run server
```

Wall: `http://localhost:8080/`  
Admin: `http://localhost:8080/admin/`

Node.js ≥ 22.18. Runtime is `npm run server` (`serveronly`). Operators who only want to run a wall should pin an annotated tag; see [README.md](README.md).

Set `language` and `locale` in `config/config.js`. Leave timezone fields empty to use the machine timezone.

## Tests before a pull request

```bash
npm run test:unit
npm run test:layout
python3 kiosk/test_mm_viewer.py -v
```

`npm run test:unit` and `npm run test:layout` use a temporary layout file and leave the checkout's gitignored `data/layouts/active.json` unchanged. The live server still uses that operator path.

Run lint when the change needs it, and especially when the pull request should be ready to merge:

```bash
npm run test:prettier
npm run test:js
npm run test:css
npm run test:markdown
```

Format and lint helpers: `npm run lint:prettier`, `npm run lint:js`, `npm run lint:css`, `npm run lint:markdown`.

Local tests stay required after GitHub Actions produces repository workflow runs. Shared CI is a gate, not a substitute for running these commands before opening the pull request.

## Pull requests

1. Branch from current `develop`.
2. Keep secrets out of git. Do not commit `config/config.js`, `data/layouts/active.json`, or API keys.
3. Run `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py -v`. Run lint when the change needs it.
4. Add a note under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
5. Open the pull request against `develop`.
6. Merge only when the bar below is met. Fix failures on the branch.

GitHub Actions still produces **no repository workflow runs**. Until those jobs run, green cannot mean those workflows.

### What green means while GitHub Actions produces no repository workflow runs

Until repository workflows actually run, a pull request is green enough to merge when all of these are true:

- The author ran `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py`, and lint when the change needs it, and those commands passed on the pull request head.
- SonarCloud Quality Gate passed on that pull request, when SonarCloud reported.
- GitGuardian succeeded on that pull request, when GitGuardian reported.
- The diff does not add secrets, does not target `master`, and does not treat `master` as the product.

A missing Actions run is not a failure today, because the check cannot start. Do not wait for a workflow run that the repository setting prevents. Do not treat a Dependabot success as proof that product tests ran.

### What green means after those jobs run

After GitHub Actions produces repository workflow runs, a new pull request into `develop` should create `Run Automated Tests` and the other pull request workflows. Then green means:

- Style job passed (Prettier, ESLint, Stylelint, markdownlint).
- Test matrix passed on Node `22.18.0`, `22.x`, and `24.x` (`npm run test:unit`, `npm run test:layout`, `python3 kiosk/test_mm_viewer.py`).
- Dependency review passed, when that workflow runs.
- Changelog enforcer passed, unless the skip label is used on purpose.
- SonarCloud Quality Gate and GitGuardian still passed on the pull request.

Touch is not implemented. Do not document or ship UI as if a touch model exists.

## How tags are cut

A maintainer cuts a release from `develop` after the changes that should ship are merged and the merge bar above is green.

The newest annotated tag today is `v0.2.8`. The next tag is cut the same way.

1. Set `package.json` (and the lockfile version field) to the new `0.2.x` number so the version matches the tag.
2. Move the changelog notes into a dated version section if the release needs that.
3. Create an annotated tag on that `develop` commit. The current pattern, as used for `v0.2.8`, is:

   ```bash
   git checkout develop
   git pull origin develop
   git tag -a v0.2.8 -m "Release v0.2.8: short summary"
   git push origin v0.2.8
   ```

   Cut the next tag the same way, with the next `v0.2.x` number.

4. Leave `master` alone. Do not merge `develop` to `master` and do not run `scripts/release-to-master.sh`.

Operators then `git fetch --tags` and check out the new tag. Prove a new tag on an always-on wall with the worktree procedure in [kiosk/README.md](kiosk/README.md) before moving the live checkout.

## Support boundaries

Pull requests on this repository are welcome.

GitHub Issues are disabled on this repository. Do not file GitHub issues here.

This project does not offer remote login to anyone's home machine, a hosted dashboard, or API keys for regional services. Each install keeps its own keys in gitignored local files.

The display is look-only. Touch is not implemented.

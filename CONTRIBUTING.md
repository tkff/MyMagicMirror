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

CI also runs Prettier, ESLint, Stylelint, and markdownlint:

```bash
npm run test:prettier
npm run test:js
npm run test:css
npm run test:markdown
```

Format and lint helpers: `npm run lint:prettier`, `npm run lint:js`, `npm run lint:css`, `npm run lint:markdown`.

## Pull requests

1. Branch from current `develop`.
2. Keep secrets out of git. Do not commit `config/config.js`, `data/layouts/active.json`, or API keys.
3. Run `npm run test:unit`, `npm run test:layout`, and `python3 kiosk/test_mm_viewer.py -v`.
4. Add a note under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
5. Open the pull request against `develop`.
6. Wait for CI. Fix failures on the branch.

Touch is not implemented. Do not document or ship UI as if a touch model exists.

## How tags are cut

A maintainer cuts a release from `develop` after the changes that should ship are merged and CI is green:

1. Set `package.json` (and the lockfile version field) to the new `0.2.x` number so the version matches the tag.
2. Move the changelog notes into a dated version section if the release needs that.
3. Create an annotated tag on that `develop` commit, for example:

   ```bash
   git checkout develop
   git pull origin develop
   git tag -a v0.2.7 -m "Release v0.2.7: short summary"
   git push origin v0.2.7
   ```

4. Leave `master` alone. Do not merge `develop` to `master` and do not run `scripts/release-to-master.sh`.

Operators then `git fetch --tags` and check out the new tag.

## Support boundaries

Issues and pull requests are welcome.

This project does not offer remote login to anyone’s home machine, a hosted dashboard, or API keys for regional services. Each install keeps its own keys in gitignored local files.

The display is look-only. Touch is not implemented.

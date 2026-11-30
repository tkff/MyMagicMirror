#!/usr/bin/env bash
# Promote develop → master as a release. Run from repo root when ready to release.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${1:-}"
if [[ -z "$VERSION" ]]; then
  echo "Usage: scripts/release-to-master.sh <version>"
  echo "Example: scripts/release-to-master.sh 1.0.0"
  exit 1
fi

git fetch origin
git checkout develop
git pull --ff-only origin develop

git checkout master
git pull --ff-only origin master
git merge --no-ff develop -m "Release v${VERSION}"
git tag -a "v${VERSION}" -m "Release v${VERSION}"

git push origin master
git push origin "v${VERSION}"

git checkout develop
echo "Released v${VERSION} on master. Back on develop."

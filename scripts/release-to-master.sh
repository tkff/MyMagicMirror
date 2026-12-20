#!/usr/bin/env bash
# Disabled until master is this product (not MagicMirror 2.32).
# Live releases are annotated tags on develop (e.g. v0.2.6).
set -euo pipefail

echo "refused: scripts/release-to-master.sh is disabled until master is this product." >&2
echo "Ship releases as annotated tags on develop (e.g. git tag -a vX.Y.Z)." >&2
exit 1

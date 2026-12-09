#!/usr/bin/env bash
# Bring flops solved on GitHub Actions (branches solve/<scenario>, see
# .github/workflows/solve-library.yml) into library/<scenario> on the current branch,
# rebuild the indexes with merge-library.mjs, run the tests and commit.
#   bash scripts/merge-solve-branch.sh SCENARIO [SCENARIO...]
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp)
for SC in "$@"; do
  d="library/$SC/flops"
  if ! git fetch -q origin "solve/$SC" 2>/dev/null; then echo "$SC: no branch solve/$SC"; continue; fi
  comm -13 <(git ls-tree --name-only HEAD "$d/" | sort) <(git ls-tree --name-only FETCH_HEAD "$d/" | sort) > "$tmp"
  # complete pairs only
  grep '\.json$' "$tmp" | while read -r j; do grep -qx "${j%.json}.bin" "$tmp" && printf '%s\n%s\n' "$j" "${j%.json}.bin"; done > "$tmp.pairs" || true
  echo "$SC: $(( $(wc -l < "$tmp.pairs") / 2 )) new flops"
  [ -s "$tmp.pairs" ] && xargs git checkout FETCH_HEAD -- < "$tmp.pairs"
  node scripts/merge-library.mjs --scenario "$SC" | tail -1
done
rm -f "$tmp" "$tmp.pairs"
npm test 2>&1 | grep -E "^# (pass|fail)"
git add -A library
if git diff --cached --quiet; then echo "nothing new"; exit 0; fi
summary=$(for SC in "$@"; do f="library/$SC/index.json"; if git diff --cached --quiet -- "library/$SC"; then continue; fi; echo "$SC $(node -e "console.log(require('./$f').flops.length)")"; done | paste -sd, -)
git commit -qm "Library from GitHub Actions: $summary${COMMIT_TRAILER:+

$COMMIT_TRAILER}"
echo "committed: $summary"

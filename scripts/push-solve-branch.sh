#!/usr/bin/env bash
# Commit the flop files in DIR (complete .bin + .json pairs; EXT=mw for multiway .mw files) to library/$SCENARIO/flops
# on the branch solve/$SCENARIO, creating it from the current commit if needed, and
# push, retrying when another job pushed first. Used by .github/workflows/solve-library.yml.
#   SCENARIO=... LABEL=... bash scripts/push-solve-branch.sh DIR
set -euo pipefail
DIR=$1
BR="solve/$SCENARIO"
shopt -s nullglob
files=()
for j in "$DIR"/*.json; do b="${j%.json}.${EXT:-bin}"; [ -e "$b" ] && files+=("$j" "$b"); done
[ ${#files[@]} -gt 0 ] || { echo "nothing to push"; exit 0; }
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
base=$(git rev-parse HEAD)
for i in $(seq 1 12); do
  if git fetch -q --depth=1 origin "$BR" 2>/dev/null; then git checkout -q -f -B push-tmp FETCH_HEAD; else git checkout -q -f -B push-tmp "$base"; fi
  mkdir -p "library/$SCENARIO/flops"
  cp "${files[@]}" "library/$SCENARIO/flops/"
  git add "library/$SCENARIO/flops"
  if git diff --cached --quiet; then echo "already on $BR"; exit 0; fi
  git commit -qm "Library: $SCENARIO $LABEL ($(( ${#files[@]} / 2 )) flops)"
  if git push -q origin "HEAD:refs/heads/$BR"; then echo "pushed $(( ${#files[@]} / 2 )) flops to $BR"; exit 0; fi
  sleep $(( (RANDOM % 20) + 5 * i ))
done
echo "push failed"; exit 1

#!/bin/sh
# commit + push to feat/app-build, rebasing over other agents' pushes. usage: push.sh "msg"
set -e
cd "$(git rev-parse --show-toplevel)"
git add lab/brand/3d/blender docs/PROGRESS.md 2>/dev/null || true
git diff --cached --quiet || git commit -qm "$1"
for i in 1 2 3 4; do
  git fetch -q --depth 20 origin feat/app-build && git rebase -q origin/feat/app-build && git push -q origin HEAD:feat/app-build && { git log --oneline -1; exit 0; }
  sleep 3
done
exit 1

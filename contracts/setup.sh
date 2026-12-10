#!/usr/bin/env bash
# Fetches forge-std (MIT/Apache-2.0) into contracts/lib at a pinned commit. Not committed; run once before forge.
set -euo pipefail
cd "$(dirname "$0")"
PIN=bf647bd6046f2f7da30d0c2bf435e5c76a780c1b   # tag v1.16.2
mkdir -p lib
if [ ! -d lib/forge-std/.git ]; then
  git init -q lib/forge-std
  git -C lib/forge-std remote add origin https://github.com/foundry-rs/forge-std.git
fi
git -C lib/forge-std fetch -q --depth 1 origin "$PIN"
git -C lib/forge-std -c advice.detachedHead=false checkout -q "$PIN"
test "$(git -C lib/forge-std rev-parse HEAD)" = "$PIN"
echo "forge-std ready at $PIN"

#!/usr/bin/env bash
# Usage: update.sh [tag]   (default: elephant-tt-api's latest tag)
set -euo pipefail
cd "$(dirname "$0")/.."

src_repo=${ELEPHANT_TT_API_REPO:-https://github.com/ttab/elephant-tt-api.git}
tag=${1:-}

checkout=$(mktemp -d -t ele-tt-api-XXXXXX)
staged=$(mktemp -d "$PWD/.codegen.XXXXXX")
trap 'rm -rf "$checkout" "$staged"' EXIT

if [ -z "$tag" ]; then
  git clone --quiet "$src_repo" "$checkout"
  tag=$(git -C "$checkout" describe --tags --abbrev=0)
  git -C "$checkout" checkout --quiet "$tag"
else
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$tag" "$src_repo" \
    "$checkout"
fi

# protoTag names the tag the committed code was generated from; the version is the release's.
if [ "$(node -p "require('./package.json').protoTag")" = "$tag" ]; then
  echo "Already generated from $tag, no code generation is necessary"
  exit 0
fi

# Every proto in the tag but the ones it vendors from elephant-api.
(cd "$checkout" && find . -name '*.proto' -not -path './.git/*' -not -path './rpc/vendor/*' \
  -printf '%P\n') |
  LC_ALL=C sort |
  while read -r proto; do
    install -D -m 644 "$checkout/$proto" "$staged/proto/$proto"
  done
if [ ! -d "$staged/proto" ]; then
  echo "no .proto files in elephant-tt-api $tag" >&2
  exit 1
fi

# The services embed newsdoc messages, compiled against @ttab/elephant-api's copy, which is
# the one the generated code imports.
install -D -m 644 ../elephant-api/proto/newsdoc/newsdoc.proto \
  "$staged/vendor/newsdoc/newsdoc.proto"

# An interrupt partway through would leave protos from two versions.
trap '' INT TERM HUP
rm -rf proto vendor
mv "$staged/proto" proto
mv "$staged/vendor" vendor

node scripts/exports.mjs
node -e '
  const fs = require("node:fs")
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"))
  pkg.protoTag = process.argv[1]
  fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n")
' "$tag"
bash scripts/generate.sh

echo "Generated from elephant-tt-api $tag"
echo "Build with 'pnpm build', then record the release with: pnpm change"

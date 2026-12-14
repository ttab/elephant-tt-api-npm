#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# buf drives protoc-gen-es from this package's node_modules, both pinned in package.json, so
# the output depends on proto/ and vendor/ alone. Nothing is installed globally or fetched.

# Generated aside and swapped in only on success, so a failed run leaves src/ as it was.
tmp="$(mktemp -d "$PWD/.codegen.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
PATH="$PWD/node_modules/.bin:$PATH" buf generate -o "$tmp"

# The newsdoc messages are @ttab/elephant-api's, so there is one DocumentSchema in a bundle.
# protoc-gen-es can only rewrite a relative import to a deep path, which the package does not
# export, so the generated relative import is pointed at the subpath here.
find "$tmp/src" -name '*.ts' -exec \
  sed -E -i 's#"(\.\./)+newsdoc/newsdoc_pb\.js"#"@ttab/elephant-api/newsdoc"#' {} +
if grep -rq 'newsdoc_pb' "$tmp/src"; then
  echo "a newsdoc import was left pointing into this package" >&2
  exit 1
fi

# An interrupt between the rm and the mv would run the trap over the staged copy.
trap '' INT TERM HUP
rm -rf src
mv "$tmp/src" src
rm -rf "$tmp"

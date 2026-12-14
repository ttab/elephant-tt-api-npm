# @ttab/elephant-tt-api

## 0.7.0

### Minor Changes

- Connect-ES replaces protobuf-ts, generated with protoc-gen-es from elephant-tt-api v0.9.0:
  `baboon`, `eidos`, `everysport`, `intelligence`, `ntb` and `wires`, each exporting message
  schemas and the service descriptors `createClient` from `@connectrpc/connect` takes. The
  Twirp clients are gone, and so is `genai`, which v0.9.0 no longer declares. NewsDoc
  messages are `@ttab/elephant-api/newsdoc`'s rather than a copy of this package's own, so it
  now depends on `@ttab/elephant-api`. The package is ESM only.

### Patch Changes

- Updated dependencies:
  - @ttab/elephant-api@0.25.0

## 0.6.1

### Patch Changes

- Moves the package's repository link on GitHub Packages to the monorepo. The manifest already names it; a publish is what makes the registry act on it, and publish permission follows that link.

## 0.6.1-beta.1

### Patch Changes

- Moves the package's repository link on GitHub Packages to the monorepo. The manifest already names it; a publish is what makes the registry act on it, and publish permission follows that link.

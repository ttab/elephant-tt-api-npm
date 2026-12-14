# @ttab/elephant-tt-api

Connect-ES messages and service descriptors for every service in
[`elephant-tt-api`](https://github.com/ttab/elephant-tt-api), TT's own elephant services,
generated with `protoc-gen-es`. Up to 0.6.1 the package held protobuf-ts clients that called
the services over Twirp; from 0.7.0 it is Connect-ES only, like
[`@ttab/elephant-api`](../elephant-api/README.md), whose migration notes apply here too.

## Install

Published to GitHub Packages, not npmjs, so the `@ttab` scope needs mapping. GitHub
Packages requires a token even for public packages, so an install without one fails
with a 401. In `.npmrc`:

```
@ttab:registry=https://npm.pkg.github.com/
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

```sh
npm install @ttab/elephant-tt-api @ttab/elephant-api @connectrpc/connect
```

The package is ESM only and depends on `@bufbuild/protobuf` and `@ttab/elephant-api`.

## Entry points

One subpath per proto file, named by the same rule as `@ttab/elephant-api`'s: a
`service.proto` by its directory, with a `v1` directory dropped.

| Import | Proto | Services |
| --- | --- | --- |
| `@ttab/elephant-tt-api/baboon` | `baboon/service.proto` | `Assets`, `Print` |
| `@ttab/elephant-tt-api/eidos` | `eidos/service.proto` | `Tagger` |
| `@ttab/elephant-tt-api/everysport` | `everysport/service.proto` | `Manage` |
| `@ttab/elephant-tt-api/intelligence` | `ttab/intelligence/v1/service.proto` | `GenerateService` |
| `@ttab/elephant-tt-api/ntb` | `ntb/service.proto` | `Metadata`, `Media`, `Nynorsk` |
| `@ttab/elephant-tt-api/wires` | `ttab/wires/v1/service.proto` | `RssFeedService` |

```ts
import { createClient } from '@connectrpc/connect'
import { createConnectTransport } from '@connectrpc/connect-web'
import { Media } from '@ttab/elephant-tt-api/ntb'

const ntb = createClient(Media, createConnectTransport({ baseUrl: 'https://ntb.api.example' }))
```

## NewsDoc

The services that embed NewsDoc documents embed `@ttab/elephant-api/newsdoc`'s messages: the
generated code imports them from there, so a `Document` is the same type and the same schema
whichever package a message came from. elephant-tt-api vendors its own copy of
`newsdoc.proto`; this package ignores it and compiles against `@ttab/elephant-api`'s, kept in
`vendor/` so its import path resolves.

## Versions

The package is versioned by its releases, like every package here, and `protoTag` in
`package.json` names the `elephant-tt-api` tag the committed code was generated from.

## Regenerating

```sh
pnpm -F @ttab/elephant-tt-api update            # latest elephant-tt-api tag
pnpm -F @ttab/elephant-tt-api update v0.9.0     # an explicit tag
pnpm -F @ttab/elephant-tt-api build
pnpm change                                     # record the release
```

`update` clones elephant-tt-api at the tag, replaces `proto/` with every `.proto` in it except
`rpc/vendor/`, copies `newsdoc.proto` from `../elephant-api/proto` into `vendor/`, derives the
`exports` map, records the tag as `protoTag` and runs `generate`. Update `@ttab/elephant-api`
first.

`generate` runs `buf generate` over `proto/` with the pinned `protoc-gen-es`, then points the
generated relative newsdoc imports at `@ttab/elephant-api/newsdoc`: protoc-gen-es can only
rewrite them to a deep path, which `@ttab/elephant-api` does not export. `src/` is entirely
generated and is replaced whole; never hand-edit it. `__tests__/codegen.test.ts` regenerates
it and fails on any byte of difference.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import {
  cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { withoutExperimentalWarnings } from './helpers/stderr'

const PKG = resolve(__dirname, '..')

let root: string
let pkg: string

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort()
}

function tree(dir: string): Record<string, string> {
  return Object.fromEntries(files(join(pkg, dir)).map((path) => [
    path, readFileSync(join(pkg, dir, path), 'utf8')
  ]))
}

interface Manifest {
  protoTag: string
  exports: Record<string, unknown>
}

function manifest(): Manifest {
  return JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')) as Manifest
}

function staged(): string[] {
  return readdirSync(pkg).filter((name) => name.startsWith('.codegen.'))
}

function fixtureEnv(): Record<string, string> {
  return {
    PATH: process.env.PATH ?? '',
    HOME: root,
    TMPDIR: root,
    LANG: 'C',
    LC_ALL: 'C',
    GIT_AUTHOR_NAME: 'test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1'
  }
}

function run(script: string, args: string[] = [], env: Record<string, string> = {}) {
  const result = spawnSync('bash', [join(pkg, 'scripts', script), ...args], {
    env: { ...fixtureEnv(), ...env },
    encoding: 'utf8'
  })
  return { ...result, stderr: withoutExperimentalWarnings(result.stderr) }
}

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync('git', args, { cwd, env: fixtureEnv() })
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${String(result.stderr)}`)
}

function write(dir: string, contents: Record<string, string>): void {
  for (const [path, content] of Object.entries(contents)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
}

const NEWSDOC = 'syntax = "proto3";\npackage newsdoc;\nmessage Document { string uuid = 1; }\n'
const STALE_NEWSDOC = 'syntax = "proto3";\npackage newsdoc;\nmessage Document {}\n'
const PRINT = [
  'syntax = "proto3";',
  'package ttab.baboon;',
  'import "newsdoc/newsdoc.proto";',
  'service Print { rpc Render(RenderRequest) returns (RenderRequest); }',
  'message RenderRequest { newsdoc.Document document = 1; }',
  ''
].join('\n')
const WIRES = [
  'syntax = "proto3";',
  'package ttab.wires.v1;',
  'import "newsdoc/newsdoc.proto";',
  'service Wires { rpc Get(GetRequest) returns (GetRequest); }',
  'message GetRequest { newsdoc.Document document = 1; }',
  ''
].join('\n')

function ttApiRepo(tag: string): string {
  const dir = join(root, 'elephant-tt-api')
  mkdirSync(dir)
  git(dir, 'init', '-q')
  write(dir, {
    'go.mod': 'module github.com/ttab/elephant-tt-api\n',
    'baboon/service.proto': PRINT,
    'ttab/wires/v1/service.proto': WIRES,
    'rpc/vendor/newsdoc/newsdoc.proto': STALE_NEWSDOC
  })
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'fixture')
  git(dir, 'tag', tag)
  return `file://${dir}`
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'codegen-'))
  pkg = join(root, 'elephant-tt-api-pkg')
  for (const path of ['scripts', 'proto', 'vendor', 'src', 'buf.yaml', 'buf.gen.yaml',
    'package.json']) {
    cpSync(join(PKG, path), join(pkg, path), { recursive: true })
  }
  symlinkSync(join(PKG, 'node_modules'), join(pkg, 'node_modules'))
  write(join(root, 'elephant-api'), { 'proto/newsdoc/newsdoc.proto': NEWSDOC })
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('generate.sh', () => {
  it('regenerates the committed src/ byte for byte from the committed protos', () => {
    const before = tree('src')
    rmSync(join(pkg, 'src'), { recursive: true })

    const result = run('generate.sh')

    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(tree('src')).toEqual(before)
    expect(staged()).toEqual([])
  }, 30_000)

  it('leaves src/ as it was when buf fails', () => {
    const before = tree('src')
    writeFileSync(join(pkg, 'vendor/newsdoc/newsdoc.proto'), 'this is not a proto\n')

    const result = run('generate.sh')

    expect(result.status).not.toBe(0)
    expect(tree('src')).toEqual(before)
    expect(staged()).toEqual([])
  }, 30_000)
})

describe('update.sh', () => {
  it('takes every proto at the tag, newsdoc from elephant-api, and records the tag', () => {
    const result = run('update.sh', ['v9.9.9'], { ELEPHANT_TT_API_REPO: ttApiRepo('v9.9.9') })

    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(tree('proto')).toEqual({
      'baboon/service.proto': PRINT,
      'ttab/wires/v1/service.proto': WIRES
    })
    expect(tree('vendor')).toEqual({ 'newsdoc/newsdoc.proto': NEWSDOC })
    expect(files(join(pkg, 'src'))).toEqual([
      'baboon/service_pb.ts',
      'ttab/wires/v1/service_pb.ts'
    ])
    for (const source of Object.values(tree('src'))) {
      expect(source).toContain('from "@ttab/elephant-api/newsdoc"')
      expect(source).not.toContain('newsdoc_pb')
    }
    expect(manifest().protoTag).toBe('v9.9.9')
    expect(Object.keys(manifest().exports)).toEqual(['./baboon', './wires', './package.json'])
    expect(staged()).toEqual([])
  }, 60_000)

  it('changes nothing when the package is already at the tag', () => {
    const before = { proto: tree('proto'), src: tree('src') }
    const { protoTag } = manifest()

    const result = run('update.sh', [protoTag], {
      ELEPHANT_TT_API_REPO: ttApiRepo(protoTag)
    })

    expect(result.status).toBe(0)
    expect(result.stdout).toContain('no code generation is necessary')
    expect({ proto: tree('proto'), src: tree('src') }).toEqual(before)
    expect(staged()).toEqual([])
  }, 30_000)
})

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { DescService } from '@bufbuild/protobuf'
import { createClient, createRouterTransport } from '@connectrpc/connect'
import { DocumentSchema } from '@ttab/elephant-api/newsdoc'
import { exportsFor } from '../scripts/exports.mjs'
import { LayoutPreviewRequestSchema, Print } from '../src/baboon/service_pb'
import { Media } from '../src/ntb/service_pb'

const PKG = resolve(__dirname, '..')

interface Manifest {
  exports: Record<string, { types: string, default: string } | string>
}

const manifest = JSON.parse(readFileSync(resolve(PKG, 'package.json'), 'utf8')) as Manifest

const modules = Object.entries(manifest.exports).flatMap(([subpath, target]) => (
  typeof target === 'string'
    ? []
    : [[subpath, target.default.replace(/^\.\/dist\//, '../src/').replace(/\.js$/, '')] as const]
))

function servicesOf(module: Record<string, unknown>): DescService[] {
  return Object.values(module).filter((value): value is DescService => (
    typeof value === 'object' && value !== null && (value as DescService).kind === 'service'
  ))
}

describe('exports', () => {
  it('names one subpath per committed proto, and nothing else', () => {
    expect(manifest.exports).toEqual(exportsFor(resolve(PKG, 'proto')))
  })

  it.each(modules)('%s gives createClient a client per service it declares', async (_, path) => {
    const module = await import(/* @vite-ignore */ path) as Record<string, unknown>
    const transport = createRouterTransport(() => undefined)

    for (const service of servicesOf(module)) {
      const client = createClient(service, transport) as Record<string, unknown>
      for (const method of service.methods) {
        expect(typeof client[method.localName]).toBe('function')
      }
    }
  })

  it('declares the services chrome calls', () => {
    expect(Print.typeName).toBe('ttab.baboon.Print')
    expect(Media.typeName).toBe('ttab.ntb.Media')
  })

  it('embeds the newsdoc Document @ttab/elephant-api exports, not a copy', () => {
    expect(LayoutPreviewRequestSchema.field.layout.message).toBe(DocumentSchema)
  })
})

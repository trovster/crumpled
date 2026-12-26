import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import vm from 'node:vm'
import { build } from 'vite'

test('Offline worker caches local game files, accepts a query and preserves other games', async () => {
  const bundle = await build({ logLevel: 'error', build: { write: false } })
  const output = (Array.isArray(bundle) ? bundle[0] : bundle).output
  const expected = output.map((o) => o.fileName).filter((name) => name !== 'sw.js')
  for (const name of readdirSync('public', { recursive: true })) {
    if (name.startsWith('assets/startup/') || name.includes('/.') || !/\.[a-z0-9]+$/.test(name)) continue
    expected.push(name)
  }
  const events = {},
    cache = new Map(),
    deleted = []
  const scope = 'https://example.org/crumpled/'
  const api = {
    self: { addEventListener: (k, v) => (events[k] = v), skipWaiting() {}, clients: { claim() {} } },
    Request: class extends Request {
      constructor(url, options) {
        super(new URL(url, scope), options)
      }
    },
    caches: {
      open: async (name) => {
        assert.match(name, /^crumpled-[a-f0-9]+$/)
        return {
          addAll: async (reqs) => {
            for (const r of reqs) {
              assert.equal(r.cache, 'no-cache')
              cache.set(r.url, true)
            }
          },
        }
      },
      keys: async () => ['crumpled-older', 'other-game-cache'],
      delete: (name) => deleted.push(name),
      match: async (r, options) => {
        assert.ok(options.ignoreSearch && options.ignoreVary)
        return cache.get(r.url.split('?')[0])
      },
    },
    fetch() {
      throw Error('offline')
    },
  }
  vm.runInNewContext(output.find((o) => o.fileName === 'sw.js').source, api)
  const action = (type) => new Promise((resolve) => events[type]({ waitUntil: resolve }))
  await action('install')
  await action('activate')
  assert.deepEqual(deleted, ['crumpled-older'])
  assert.deepEqual([...cache.keys()].sort(), ['./', ...expected].map((n) => new URL(n, scope).href).sort())
  const reload = await new Promise((resolve) =>
    events.fetch({ request: new Request(scope + '?touch=1'), respondWith: resolve }),
  )
  assert.equal(reload, true)
  const manifest = JSON.parse(readFileSync('public/site.webmanifest', 'utf8'))
  for (const icon of manifest.icons) assert.ok(existsSync('public/' + icon.src))
})

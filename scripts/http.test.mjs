import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { CreatorService } from '../src/service.js'
import { mountRoutes } from '../src/routes.js'
import { apply as hostApply } from '../src/index.js'

function startHttpHarness(routes) {
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname
    for (const r of routes.values()) {
      const match = r.kind === 'exact' ? r.path === pathname : pathname === r.path || pathname.startsWith(r.path + '/')
      if (match) {
        try { await r.handler(req, res, { principal: { kind: 'owner' } }) }
        catch (e) { res.writeHead(500); res.end(String(e)) }
        return
      }
    }
    res.writeHead(404); res.end('not found')
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }))
  })
}

test('host plugin entry mounts routes and serves health, rpc, upload, range media and SSE', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-creator-http-'))
  const routes = new Map()
  const fakeWebServer = {
    register: (route) => { routes.set(`${route.kind}:${route.path}`, route); return () => routes.delete(`${route.kind}:${route.path}`) },
  }
  const registeredTools = []
  const fakeCtx = {
    inject(names, cb) {
      cb({ webServer: fakeWebServer, tools: { register: (t) => { registeredTools.push(t); return () => {} } } })
    },
    effect() {},
  }
  hostApply(fakeCtx, { dataDir })
  assert.ok(registeredTools.length >= 8)

  // Also mount directly via mountRoutes for disposal check.
  const service = new CreatorService(fakeCtx, { dataDir })
  const mountDisposer = mountRoutes({ webServer: fakeWebServer }, service)
  const { server, origin } = await startHttpHarness(routes)
  try {
    const h = await (await fetch(`${origin}/dsh-creator/health`)).json()
    assert.equal(typeof h.degraded, 'boolean')
    assert.ok(h.tools.ffmpeg)

    const rpcCall = async (method, args) => (await fetch(`${origin}/dsh-creator/rpc`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ method, args }),
    })).json()

    const created = await rpcCall('createProject', { title: 'HTTP 集成测试', kind: 'short_drama' })
    assert.equal(created.ok, true)
    const pid = created.result.project.id

    // Raw binary upload
    const buf = Buffer.from('hello creator media content 0123456789')
    const up = await (await fetch(`${origin}/dsh-creator/upload?projectId=${pid}&filename=demo.txt`, { method: 'POST', body: buf })).json()
    assert.equal(up.ok, true, JSON.stringify(up))
    const assetUrl = origin + up.result.asset.url

    // Full GET
    const fullRes = await fetch(assetUrl)
    assert.equal(fullRes.status, 200)
    assert.equal(Buffer.compare(Buffer.from(await fullRes.arrayBuffer()), buf), 0)

    // Range GET
    const rangeRes = await fetch(assetUrl, { headers: { range: 'bytes=0-4' } })
    assert.equal(rangeRes.status, 206)
    assert.equal(await rangeRes.text(), 'hello')

    // Path traversal is rejected.
    const evil = await fetch(`${origin}/dsh-creator/media/..%2Fstate.json`)
    assert.notEqual(evil.status, 200)

    // SSE receives change event on project update.
    const ssePromise = new Promise((resolve, reject) => {
      const req = http.get(`${origin}/dsh-creator/events?projectId=${pid}`, (res) => {
        assert.equal(res.statusCode, 200)
        let text = ''
        res.on('data', (d) => {
          text += d.toString('utf8')
          if (text.includes('event: change')) { req.destroy(); resolve(true) }
        })
      })
      setTimeout(() => { req.destroy(); reject(new Error('SSE timeout')) }, 5000)
    })
    await new Promise(r => setTimeout(r, 100))
    await rpcCall('updateProject', { projectId: pid, patch: { title: '已更新' } })
    assert.equal(await ssePromise, true)
  } finally {
    server.close()
    await service.close()
    mountDisposer()
  }
})

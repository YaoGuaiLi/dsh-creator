import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { API_ROOT } from './constants.js'
import { mimeOf } from './service.js'
import { mediaKindOf } from './ffmpeg.js'

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.byteLength),
    'cache-control': 'no-store',
  })
  res.end(body)
}

function sameOriginOk(req) {
  const origin = req.headers.origin
  if (!origin) return true
  if (!origin.startsWith('http://') && !origin.startsWith('https://')) return true
  try {
    return new URL(origin).host === req.headers.host
  } catch { return false }
}

async function readJsonBody(req, limit = 64 * 1024 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) throw new Error('请求体过大')
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw.trim()) return {}
  return JSON.parse(raw)
}

function streamUploadToFile(req, dest, maxBytes = 2 * 1024 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0
    const out = fs.createWriteStream(dest)
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > maxBytes) {
        req.destroy()
        out.destroy()
        fs.rmSync(dest, { force: true })
        reject(new Error('上传文件超过 2GB 上限'))
      }
    })
    pipeline(req, out).then(() => {
      if (total > maxBytes) return
      resolve(total)
    }).catch((err) => {
      fs.rmSync(dest, { force: true })
      reject(err)
    })
  })
}

function serveFileWithRange(req, res, filePath, downloadName = '') {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    sendJson(res, 404, { ok: false, error: '文件不存在' })
    return
  }
  const stat = fs.statSync(filePath)
  const size = stat.size
  const headers = {
    'content-type': mimeOf(filePath),
    'accept-ranges': 'bytes',
    'cache-control': 'private, max-age=30',
  }
  if (downloadName) {
    headers['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`
  }
  const range = req.headers.range
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (m) {
      let start = m[1] ? parseInt(m[1], 10) : 0
      let end = m[2] ? parseInt(m[2], 10) : size - 1
      if (!m[1] && m[2]) {
        start = Math.max(0, size - parseInt(m[2], 10))
        end = size - 1
      }
      end = Math.min(end, size - 1)
      if (start > end || start >= size) {
        res.writeHead(416, { 'content-range': `bytes */${size}` })
        res.end()
        return
      }
      headers['content-range'] = `bytes ${start}-${end}/${size}`
      headers['content-length'] = String(end - start + 1)
      res.writeHead(206, headers)
      fs.createReadStream(filePath, { start, end }).pipe(res)
      return
    }
  }
  headers['content-length'] = String(size)
  res.writeHead(200, headers)
  fs.createReadStream(filePath).pipe(res)
}

export function mountRoutes(ctx, service) {
  const webServer = ctx.webServer || ctx.get?.('webServer')
  if (!webServer) return () => {}

  const rpcHandlers = {
    health: () => service.health(),
    listLlmModels: (a) => service.listLlmModels(a.provider),
    listProjects: (a) => service.listProjects(a),
    getProjectSnapshot: (a) => service.getProjectSnapshot(a),
    createProject: (a) => service.createProject(a),
    updateProject: (a) => service.updateProject(a),
    duplicateProject: (a) => service.duplicateProject(a),
    deleteProject: (a) => service.deleteProject(a),
    exportProject: (a) => service.exportProject(a),
    importProject: (a) => service.importProject(a),
    saveSettings: (a) => service.saveSettings(a.patch || a),
    saveAsTemplate: (a) => service.saveAsTemplate(a),
    listTemplates: () => ({ templates: service.listTemplates() }),

    updateScript: (a) => service.updateScript({ ...a, by: 'user' }),
    generateScript: (a) => service.generateScript({ ...a, by: 'user' }),
    confirmScript: (a) => service.confirmScript(a),
    returnToScript: (a) => service.returnToScript(a),

    generateStoryboard: (a) => service.generateStoryboard({ ...a, by: 'user' }),
    updateShot: (a) => service.updateShot({ ...a, by: 'user' }),
    deleteShot: (a) => service.deleteShot(a),
    batchShotPrompts: (a) => service.batchShotPrompts(a),

    importAssetFromPath: (a) => service.importAssetFromPath(a),
    importAssetFromFolder: (a) => service.importAssetFromFolder(a),
    importAssetFromUrl: (a) => service.importAssetFromUrl(a),
    listAssets: (a) => service.listAssets(a),
    updateAsset: (a) => service.updateAsset(a),
    deleteAsset: (a) => service.deleteAsset(a),
    analyzeAsset: (a) => service.analyzeAsset(a),
    analyzeSources: (a) => service.analyzeSources(a),
    planRoughCut: (a) => service.planRoughCut({ ...a, by: 'user' }),

    generateAnchorAssets: (a) => service.generateAnchorAssets(a),
    generateShotImage: (a) => service.generateShotImage(a),
    generateBatchShotImages: (a) => service.generateBatchShotImages(a),
    generateShotVideo: (a) => service.generateShotVideo(a),
    generateBatchShotVideos: (a) => service.generateBatchShotVideos(a),
    generateNarration: (a) => service.generateNarration(a),
    continueProduction: (a) => service.continueProduction(a),
    decideConfirmation: (a) => service.decideConfirmation(a),

    getTimeline: (a) => service.getTimeline(a),
    applyTimelineOps: (a) => service.applyTimelineOps({ ...a, by: 'user' }),

    listReviews: (a) => service.listReviews(a),
    reviewDecision: (a) => service.reviewDecision(a),

    listJobs: (a) => service.listJobs(a),
    cancelJob: (a) => service.cancelJob(a),
    waitForJob: (a) => service.waitForJob(a.jobId, a.timeoutMs || 1200000),
    startRender: (a) => service.startRender(a),
    listRenders: (a) => service.listRenders(a),
    deleteRender: (a) => service.deleteRender(a),
    startAgentChat: (a) => service.startAgentChat(a),
    stopAgentChat: (a) => service.stopAgentChat(a),
    chatState: (a) => service.chatState(a),
    startStep: (a) => service.startStep(a),
    applyTemplate: (a) => service.applyTemplate(a),
    capabilityMatrix: () => service.capabilityMatrix(),
    groundingSearch: (a) => service.groundingSearch(a),
  }

  const disposers = []

  disposers.push(webServer.register({
    kind: 'exact',
    path: `${API_ROOT}/health`,
    handler: async (req, res) => {
      try { sendJson(res, 200, await service.health()) }
      catch (err) { sendJson(res, 500, { ok: false, error: err.message }) }
    },
  }))

  disposers.push(webServer.register({
    kind: 'exact',
    path: `${API_ROOT}/rpc`,
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        res.writeHead(405, { allow: 'POST' }); res.end(); return
      }
      if (!sameOriginOk(req)) { sendJson(res, 403, { ok: false, error: '跨源请求被拒绝' }); return }
      try {
        const body = await readJsonBody(req)
        const method = String(body.method || '')
        const handler = rpcHandlers[method]
        if (!handler) { sendJson(res, 404, { ok: false, error: `未知接口方法: ${method}` }); return }
        const result = await handler(body.args || {})
        sendJson(res, 200, { ok: true, result })
      } catch (err) {
        sendJson(res, 200, { ok: false, error: err?.message || String(err), code: err?.code || 'CREATOR_ERROR' })
      }
    },
  }))

  disposers.push(webServer.register({
    kind: 'exact',
    path: `${API_ROOT}/upload`,
    handler: async (req, res) => {
      if (req.method !== 'POST') { res.writeHead(405); res.end(); return }
      if (!sameOriginOk(req)) { sendJson(res, 403, { ok: false, error: '跨源上传被拒绝' }); return }
      try {
        const u = new URL(req.url || '', 'http://localhost')
        const projectId = u.searchParams.get('projectId') || ''
        const filename = u.searchParams.get('filename') || 'upload.bin'
        service.store.getProject(projectId)
        const tmpDir = path.join(service.projectDir(projectId), 'media', '_incoming')
        fs.mkdirSync(tmpDir, { recursive: true })
        const tmpFile = path.join(tmpDir, `upload_${Date.now()}_${path.basename(filename).replace(/[^\w.一-龥-]/g, '_')}`)
        await streamUploadToFile(req, tmpFile)
        const assetId = `asset_${crypto.randomBytes(6).toString('hex')}`
        const ext = path.extname(filename) || '.bin'
        const destFile = path.join(service.projectDir(projectId), 'media', `${assetId}${ext}`)
        fs.renameSync(tmpFile, destFile)
        const result = await service._registerAssetFile({
          projectId,
          assetId,
          filePath: destFile,
          name: path.basename(filename),
          kind: mediaKindOf(destFile),
          origin: 'upload',
        })
        sendJson(res, 200, { ok: true, result })
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err?.message || String(err) })
      }
    },
  }))

  disposers.push(webServer.register({
    kind: 'prefix',
    path: `${API_ROOT}/media`,
    handler: async (req, res) => {
      try {
        const u = new URL(req.url || '', 'http://localhost')
        const urlPath = u.pathname.replace(/\/+$/, '')
        const filePath = service.store.resolveMediaUrl(urlPath)
        const download = u.searchParams.get('download')
        serveFileWithRange(req, res, filePath, download === '1' ? path.basename(filePath) : '')
      } catch (err) {
        sendJson(res, 403, { ok: false, error: err.message })
      }
    },
  }))

  disposers.push(webServer.register({
    kind: 'exact',
    path: `${API_ROOT}/events`,
    handler: (req, res) => {
      const u = new URL(req.url || '', 'http://localhost')
      const filterProjectId = u.searchParams.get('projectId') || ''
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      })
      res.write(`event: hello\ndata: {"ok":true}\n\n`)
      const onChange = (evt) => {
        if (filterProjectId && evt.projectId && evt.projectId !== filterProjectId) return
        try { res.write(`event: change\ndata: ${JSON.stringify(evt)}\n\n`) } catch { /* closing */ }
      }
      service.store.events.on('change', onChange)
      const hb = setInterval(() => {
        try { res.write(': ping\n\n') } catch { /* ignore */ }
      }, 25000)
      if (hb.unref) hb.unref()
      const cleanup = () => {
        clearInterval(hb)
        service.store.events.off('change', onChange)
      }
      req.on('close', cleanup)
      res.on('close', cleanup)
    },
  }))

  return () => {
    for (const d of disposers.splice(0)) {
      try { d() } catch { /* ignore */ }
    }
  }
}

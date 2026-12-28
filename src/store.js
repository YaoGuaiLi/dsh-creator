import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { EventEmitter } from 'node:events'
import { SCHEMA_VERSION } from './constants.js'

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`
}

export function nowIso() {
  return new Date().toISOString()
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

/**
 * Durable JSON state + on-disk media vault for Creator projects.
 * Atomic writes (tmp + rename), write serialization and change notifications.
 */
export class CreatorStore {
  constructor(dataDir) {
    this.dataDir = dataDir
    this.stateFile = path.join(dataDir, 'state.json')
    this.mediaRoot = path.join(dataDir, 'projects')
    this.state = {
      schemaVersion: SCHEMA_VERSION,
      projects: {},
      assets: {},
      jobs: {},
      reviews: {},
      confirmations: {},
      renders: {},
      templates: [],
      chat: {},
      settings: {},
    }
    this.events = new EventEmitter()
    this.events.setMaxListeners(50)
    this._writeChain = Promise.resolve()
    this._saveTimer = null
    this._load()
  }

  _load() {
    fs.mkdirSync(this.mediaRoot, { recursive: true })
    if (!fs.existsSync(this.stateFile)) return
    try {
      const parsed = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'))
      if (parsed && typeof parsed === 'object') {
        for (const key of Object.keys(this.state)) {
          if (parsed[key] !== undefined) this.state[key] = parsed[key]
        }
      }
    } catch (err) {
      const backup = `${this.stateFile}.corrupt-${Date.now()}`
      try { fs.copyFileSync(this.stateFile, backup) } catch { /* ignore */ }
      console.warn(`[dsh-creator] state file unreadable, backed up to ${backup}: ${err.message}`)
    }
  }

  save() {
    if (this._saving) return Promise.resolve()
    this._saving = true
    try {
      const tmp = `${this.stateFile}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8')
      fs.renameSync(tmp, this.stateFile)
    } catch (err) {
      console.error(`[dsh-creator] persist failed: ${err.message}`)
    } finally {
      this._saving = false
    }
    return Promise.resolve()
  }

  async flush() {
    this.save()
  }

  notify(projectId, kind = 'state', extra = {}) {
    this.events.emit('change', { projectId, kind, at: Date.now(), ...extra })
  }

  projectDir(projectId) {
    const dir = path.join(this.mediaRoot, projectId)
    for (const sub of ['media', 'renders', 'frames', 'subtitles', 'exports']) {
      fs.mkdirSync(path.join(dir, sub), { recursive: true })
    }
    return dir
  }

  assertSafePath(targetPath) {
    const resolved = path.resolve(targetPath)
    const root = path.resolve(this.dataDir)
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      throw new Error('路径不在 Creator 媒体库内')
    }
    return resolved
  }

  /** Build a browser-accessible media URL for a file inside the Creator vault. */
  mediaUrlFor(filePath) {
    if (!filePath) return ''
    const resolved = path.resolve(filePath)
    const root = path.resolve(this.dataDir)
    if (!resolved.startsWith(root + path.sep)) return ''
    const rel = path.relative(root, resolved).split(path.sep).map(encodeURIComponent).join('/')
    return `/dsh-creator/media/${rel}`
  }

  resolveMediaUrl(urlPath) {
    const prefix = '/dsh-creator/media/'
    if (!urlPath.startsWith(prefix)) return null
    const rel = urlPath.slice(prefix.length).split('/').map(s => decodeURIComponent(s)).join(path.sep)
    const resolved = path.resolve(this.dataDir, rel)
    this.assertSafePath(resolved)
    return resolved
  }

  listProjects() {
    return Object.values(this.state.projects)
      .map(p => clone(p))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
  }

  getProject(projectId) {
    const p = this.state.projects[projectId]
    if (!p) throw new Error(`项目不存在: ${projectId}`)
    return p
  }

  putProject(project) {
    project.updatedAt = nowIso()
    this.state.projects[project.id] = project
    this.save()
    this.notify(project.id, 'project')
    return project
  }

  deleteProject(projectId) {
    delete this.state.projects[projectId]
    for (const [id, a] of Object.entries(this.state.assets)) if (a.projectId === projectId) delete this.state.assets[id]
    for (const [id, j] of Object.entries(this.state.jobs)) if (j.projectId === projectId) delete this.state.jobs[id]
    for (const [id, r] of Object.entries(this.state.reviews)) if (r.projectId === projectId) delete this.state.reviews[id]
    for (const [id, c] of Object.entries(this.state.confirmations)) if (c.projectId === projectId) delete this.state.confirmations[id]
    for (const [id, r] of Object.entries(this.state.renders)) if (r.projectId === projectId) delete this.state.renders[id]
    delete this.state.chat[projectId]
    this.save()
    this.notify(projectId, 'project-deleted')
  }

  putAsset(asset) {
    asset.updatedAt = nowIso()
    this.state.assets[asset.id] = asset
    this.save()
    this.notify(asset.projectId, 'asset')
    return asset
  }

  getAsset(assetId) {
    const a = this.state.assets[assetId]
    if (!a) throw new Error(`资产不存在: ${assetId}`)
    return a
  }

  projectAssets(projectId) {
    return Object.values(this.state.assets)
      .filter(a => a.projectId === projectId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(clone)
  }

  putJob(job) {
    job.updatedAt = nowIso()
    this.state.jobs[job.id] = job
    this.save()
    this.notify(job.projectId, 'job', { jobId: job.id })
    return job
  }

  projectJobs(projectId) {
    return Object.values(this.state.jobs)
      .filter(j => j.projectId === projectId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(clone)
  }

  putReview(review) {
    review.updatedAt = nowIso()
    this.state.reviews[review.id] = review
    this.save()
    this.notify(review.projectId, 'review')
    return review
  }

  projectReviews(projectId) {
    return Object.values(this.state.reviews)
      .filter(r => r.projectId === projectId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(clone)
  }

  putConfirmation(card) {
    card.updatedAt = nowIso()
    this.state.confirmations[card.id] = card
    this.save()
    this.notify(card.projectId, 'confirmation')
    return card
  }

  projectConfirmations(projectId) {
    return Object.values(this.state.confirmations)
      .filter(c => c.projectId === projectId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(clone)
  }

  projectRenders(projectId) {
    return Object.values(this.state.renders)
      .filter(r => r.projectId === projectId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(r => ({ ...clone(r), url: r.filePath ? this.mediaUrlFor(r.filePath) : '' }))
  }

  chatHistory(projectId) {
    return this.state.chat[projectId] || []
  }

  appendChat(projectId, items) {
    const list = this.state.chat[projectId] || (this.state.chat[projectId] = [])
    list.push(...items)
    while (list.length > 200) list.shift()
    this.save()
    this.notify(projectId, 'chat')
  }

  settings() {
    return this.state.settings || {}
  }

  saveSettings(patch) {
    this.state.settings = { ...(this.state.settings || {}), ...patch }
    this.save()
    this.notify(null, 'settings')
    return this.state.settings
  }

  snapshotProject(projectId) {
    const p = clone(this.getProject(projectId))
    return { project: p, assets: Object.values(this.state.assets).filter(a => a.projectId === projectId).map(clone) }
  }
}

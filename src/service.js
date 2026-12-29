import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { CreatorStore, uid, nowIso } from './store.js'
import {
  API_ROOT, BUILTIN_TEMPLATES, DEFAULT_SETTINGS, DEFAULT_SUBTITLE_STYLE, PRICE_TABLE,
  RATIO_DIMENSIONS, RESOLUTION_SCALES, R2V_REFERENCE_ORDER, VIDEO_CAPABILITY_RULES,
  findVideoCapability, resolutionFor, validateVideoRequest,
} from './constants.js'
import {
  detectTools, extractFrame, mediaKindOf, probeMedia, renderTimeline,
} from './ffmpeg.js'
import { applyContextBudget, completeChat, completeVlm, extractJson, findProfile, resolveSecret } from './llm.js'
import { generateImage, generateVideo, synthesizeTts, transcribeAudio, webGrounding } from './providers.js'
import { estimateImageCost, estimateVideoCost } from './pricing.js'

const clone = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v))
const MEDIA_MIME = {
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.srt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
}

export function mimeOf(filePath) {
  return MEDIA_MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
}

export function defaultDataDir(config = {}) {
  if (config.dataDir) return path.resolve(config.dataDir)
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'creator')
}

export class CreatorError extends Error {
  constructor(message, code = 'CREATOR_ERROR', extra = {}) {
    super(message)
    this.code = code
    this.extra = extra
  }
}

export function isScriptConfirmed(project) {
  if (!project.requireScriptConfirmation) return true
  return Boolean(project.scriptConfirmed && project.confirmedScriptVersion === project.scriptVersion)
}

export function canProduceMedia(project) {
  return isScriptConfirmed(project)
}

export function defaultProject(input = {}) {
  const kind = ['short_drama', 'edit', 'general'].includes(input.kind) ? input.kind : 'short_drama'
  const now = nowIso()
  const id = uid('proj')
  const requireScriptConfirmation = input.requireScriptConfirmation !== undefined
    ? Boolean(input.requireScriptConfirmation)
    : kind === 'short_drama'
  return {
    id,
    title: input.title || '未命名创作项目',
    goal: input.goal || '',
    kind,
    ratio: input.ratio || '16:9',
    resolution: input.resolution || '720p',
    style: input.style || '',
    templateId: input.templateId || '',
    presentation: input.presentation || {},
    requireScriptConfirmation,
    scriptConfirmed: !requireScriptConfirmation,
    scriptVersion: 1,
    confirmedScriptVersion: requireScriptConfirmation ? null : 1,
    script: {
      logline: input.logline || '',
      synopsis: input.synopsis || '',
      scriptText: input.scriptText || '',
      characters: [],
      scenes: [],
      episodes: [],
    },
    storyboard: [],
    timeline: {
      clips: [],
      subtitles: [],
      overlays: [],
      audioTracks: [],
      subtitleStyle: clone(DEFAULT_SUBTITLE_STYLE),
    },
    modelBindings: input.modelBindings || {},
    workGraph: [],
    tags: [],
    sourcePaths: [],
    createdAt: now,
    updatedAt: now,
  }
}

export class CreatorService {
  constructor(ctx, config = {}) {
    this.ctx = ctx
    this.config = config || {}
    const dir = defaultDataDir(this.config)
    this.store = new CreatorStore(dir)
    this.activeJobs = new Map()
    this.chatAborts = new Map()
    this.chatLive = new Map()
    this.pendingRenderLocks = new Set()
    this._initDefaultSettings()
  }

  _initDefaultSettings() {
    const merged = { ...DEFAULT_SETTINGS, ...this.store.settings() }
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
      if (this.config[k] !== undefined && merged[k] === DEFAULT_SETTINGS[k]) merged[k] = this.config[k]
    }
    this.store.state.settings = merged
  }

  get settings() {
    return { ...DEFAULT_SETTINGS, ...this.store.settings() }
  }

  projectDir(projectId) {
    return this.store.projectDir(projectId)
  }

  async health() {
    const tools = detectTools({ ...this.settings, ffmpegPath: this.settings.ffmpegPath || this.config.ffmpegPath })
    const llm = this.ctx?.llm || this.ctx?.get?.('llm')
    let llmProviders = []
    if (llm) {
      try { llmProviders = await llm.listProviders() } catch { llmProviders = [] }
    }
    const s = this.settings
    const modelStatus = {
      llm: { configured: Boolean(s.llmBaseUrl || s.llmProvider || llmProviders.length), detail: s.llmBaseUrl ? `${s.llmModel} (${s.llmBaseUrl})` : (s.llmProvider ? `${s.llmProvider}/${s.llmModel}` : (llmProviders.length ? `DSH 默认模型（${llmProviders.length} 个提供商）` : '未配置')) },
      vlm: { configured: Boolean(findProfile(s, 'vlm') || llmProviders.length), detail: findProfile(s, 'vlm')?.model || (llmProviders.length ? 'DSH 默认模型' : '未配置') },
      image: { configured: Boolean(findProfile(s, 'image')), detail: findProfile(s, 'image')?.model || '未配置图片模型' },
      video: { configured: Boolean(findProfile(s, 'video')), detail: findProfile(s, 'video')?.model || '未配置视频模型' },
      asr: { configured: Boolean(findProfile(s, 'asr')), detail: findProfile(s, 'asr')?.model || '未配置（可选）' },
      tts: { configured: Boolean(findProfile(s, 'tts')), detail: findProfile(s, 'tts')?.model || '未配置（可选）' },
      grounding: { configured: Boolean(s.groundingProvider), detail: s.groundingProvider || '未启用（可选）' },
    }
    return {
      ok: !tools.degraded,
      degraded: tools.degraded,
      missing: [!tools.ffmpeg.ok && 'ffmpeg', !tools.ffprobe.ok && 'ffprobe'].filter(Boolean),
      tools,
      models: modelStatus,
      llmProviders,
      settings: this.sanitizedSettings(),
      capabilitySummary: {
        r2vReferenceOrder: R2V_REFERENCE_ORDER,
        subtitleRule: '透明背景、无衬线字体、轻微描边与阴影（不添加气泡/底板/边框）',
      },
      dataDir: this.store.dataDir,
    }
  }

  sanitizedSettings() {
    const s = this.settings
    const { ...rest } = s
    return {
      ...rest,
      profiles: (s.profiles || []).map(p => ({ ...p, hasApiKeyEnv: Boolean(p.apiKeyEnv && process.env[p.apiKeyEnv]), hasSecret: false })),
    }
  }

  saveSettings(patch = {}) {
    const allowed = Object.keys(DEFAULT_SETTINGS)
    const clean = {}
    for (const k of Object.keys(patch)) {
      if (allowed.includes(k)) clean[k] = patch[k]
    }
    if (clean.profiles) {
      clean.profiles = clean.profiles.map((p, i) => ({
        id: p.id || uid('mp'),
        kind: p.kind || 'llm',
        name: p.name || `${p.kind}-${i + 1}`,
        protocol: p.protocol || 'openai-compatible',
        baseUrl: p.baseUrl || '',
        model: p.model || '',
        apiKeyEnv: p.apiKeyEnv || '',
        voice: p.voice || '',
        unitPriceCny: p.unitPriceCny === '' || p.unitPriceCny === undefined ? undefined : Number(p.unitPriceCny),
        vision: Boolean(p.vision),
      }))
    }
    this.store.saveSettings(clean)
    return this.sanitizedSettings()
  }

  async listLlmModels(provider) {
    const llm = this.ctx?.llm || this.ctx?.get?.('llm')
    if (!llm || !provider) return []
    try {
      const models = await llm.listModels(provider)
      return (models || []).map(m => ({ id: m.id, name: m.name || m.id, modalities: m.inputModalities || [] }))
    } catch { return [] }
  }

  // ---------------------------------------------------------------------------
  // Projects & templates
  // ---------------------------------------------------------------------------

  listTemplates() {
    const userTemplates = this.store.state.templates || []
    return [...BUILTIN_TEMPLATES.map(t => ({ ...clone(t), builtin: true })), ...clone(userTemplates)]
  }

  saveAsTemplate({ projectId, name, description = '' }) {
    const p = this.store.getProject(projectId)
    const tpl = {
      id: uid('tpl'),
      name: name || `${p.title} 模板`,
      description: description || p.goal.slice(0, 80),
      kind: p.kind,
      ratio: p.ratio,
      resolution: p.resolution,
      style: p.style,
      scriptSeed: p.goal,
      presentation: clone(p.presentation || {}),
      builtin: false,
      createdAt: nowIso(),
    }
    const list = this.store.state.templates || (this.store.state.templates = [])
    list.unshift(tpl)
    this.store.save()
    return tpl
  }

  async createProject(input = {}) {
    const tpl = input.templateId ? this.listTemplates().find(t => t.id === input.templateId) : null
    const kind = input.kind || tpl?.kind || 'short_drama'
    const project = defaultProject({
      ...input,
      kind,
      title: input.title || (input.goal ? String(input.goal).slice(0, 24) : (tpl?.name || '未命名创作')),
      ratio: input.ratio || tpl?.ratio || '16:9',
      resolution: input.resolution || tpl?.resolution || '720p',
      style: input.style || tpl?.style || '',
      presentation: tpl?.presentation || {},
    })
    if (tpl?.scriptSeed && !input.goal) project.goal = tpl.scriptSeed
    this.store.projectDir(project.id)
    this.rebuildWorkGraph(project)
    this.store.putProject(project)
    // Optional local source paths to ingest immediately.
    for (const sp of input.sourcePaths || []) {
      try { await this.importAssetFromPath({ projectId: project.id, filePath: sp, analyze: false }) } catch (e) { console.warn('[dsh-creator] import source failed:', e.message) }
    }
    return { project: clone(project) }
  }

  listProjects({ query = '', kind = '', sort = 'updated' } = {}) {
    let list = this.store.listProjects().map(p => this.projectSummary(p))
    if (kind) list = list.filter(p => p.kind === kind)
    if (query) {
      const q = query.toLowerCase()
      list = list.filter(p => `${p.title} ${p.goal} ${p.script?.logline || ''}`.toLowerCase().includes(q))
    }
    if (sort === 'created') list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    else if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title))
    return { projects: list }
  }

  projectSummary(p) {
    const assets = this.store.projectAssets(p.id)
    const thumbAsset = assets.find(a => a.kind === 'image' && a.role === 'storyboard') || assets.find(a => a.kind === 'image') || (assets.find(a => a.kind === 'video' && a.thumbnailFile) || null)
    const total = p.storyboard.length
    const withVideo = p.storyboard.filter(s => s.videoAssetId).length
    const renders = this.store.projectRenders(p.id).map(r => ({ ...r, url: this.store.mediaUrlFor(r.filePath) }))
    const pendingReviews = this.store.projectReviews(p.id).filter(r => r.status === 'pending').length
    return {
      id: p.id,
      title: p.title,
      goal: p.goal,
      kind: p.kind,
      ratio: p.ratio,
      resolution: p.resolution,
      requireScriptConfirmation: p.requireScriptConfirmation,
      scriptConfirmed: isScriptConfirmed(p),
      scriptVersion: p.scriptVersion,
      confirmedScriptVersion: p.confirmedScriptVersion,
      productionStage: canProduceMedia(p) ? 'production' : 'script',
      shotCount: total,
      videoReadyCount: withVideo,
      assetCount: assets.length,
      pendingReviews,
      thumbnailUrl: thumbAsset ? this.store.mediaUrlFor(thumbAsset.thumbnailFile && thumbAsset.kind === 'video' ? thumbAsset.thumbnailFile : thumbAsset.filePath) : (renders[0]?.url || ''),
      hasRendered: renders.length > 0,
      latestRenderUrl: renders[0]?.url || '',
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }
  }

  getProjectSnapshot({ projectId }) {
    const p = clone(this.store.getProject(projectId))
    const assets = this.store.projectAssets(projectId).map(a => this.publicAsset(a))
    const reviews = this.store.projectReviews(projectId)
    const confirmations = this.store.projectConfirmations(projectId)
    const jobs = this.store.projectJobs(projectId).slice(0, 50)
    const renders = this.store.projectRenders(projectId).map(r => ({ ...r, url: this.store.mediaUrlFor(r.filePath) }))
    return {
      project: p,
      scriptAllowed: canProduceMedia(p),
      assets,
      reviews,
      confirmations,
      jobs,
      renders,
      chat: this.store.chatHistory(projectId),
      templates: this.listTemplates(),
      settings: this.sanitizedSettings(),
    }
  }

  publicAsset(a) {
    return {
      ...clone(a),
      url: a.filePath ? this.store.mediaUrlFor(a.filePath) : '',
      thumbnailUrl: a.thumbnailFile ? this.store.mediaUrlFor(a.thumbnailFile) : (a.kind === 'image' && a.filePath ? this.store.mediaUrlFor(a.filePath) : ''),
    }
  }

  updateProject({ projectId, patch = {} }) {
    const p = this.store.getProject(projectId)
    const allowed = ['title', 'goal', 'ratio', 'resolution', 'style', 'tags', 'modelBindings']
    for (const k of allowed) if (patch[k] !== undefined) p[k] = patch[k]
    if (patch.requireScriptConfirmation !== undefined) {
      p.requireScriptConfirmation = Boolean(patch.requireScriptConfirmation)
      if (!p.requireScriptConfirmation) {
        p.scriptConfirmed = true
        p.confirmedScriptVersion = p.scriptVersion
      } else if (p.confirmedScriptVersion !== p.scriptVersion) {
        p.scriptConfirmed = false
      }
      this._syncVideoHoldNodes(p)
      this.rebuildWorkGraph(p)
    }
    this.store.putProject(p)
    return { project: clone(p) }
  }

  duplicateProject({ projectId }) {
    const src = clone(this.store.getProject(projectId))
    const copy = {
      ...src,
      id: uid('proj'),
      title: `${src.title} 副本`,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      workGraph: (src.workGraph || []).map(n => ({ ...n, status: n.status === 'done' ? 'ready' : n.status })),
    }
    this.store.putProject(copy)
    return { project: clone(copy) }
  }

  deleteProject({ projectId }) {
    for (const j of this.store.projectJobs(projectId)) this.cancelJob({ jobId: j.id }).catch(() => {})
    this.store.deleteProject(projectId)
    return { deleted: projectId }
  }

  async exportProject({ projectId }) {
    const snap = this.store.snapshotProject(projectId)
    const dir = path.join(this.projectDir(projectId), 'exports')
    fs.mkdirSync(dir, { recursive: true })
    const manifest = {
      format: 'dsh-creator-project',
      version: 1,
      exportedAt: nowIso(),
      ...snap,
      renders: this.store.state.renders ? Object.values(this.store.state.renders).filter(r => r.projectId === projectId) : [],
    }
    const filePath = path.join(dir, `project-${projectId}.dsh-creator.json`)
    fs.writeFileSync(filePath, JSON.stringify(manifest, null, 2), 'utf8')
    return { filePath, url: this.store.mediaUrlFor(filePath), manifest }
  }

  async importProject({ manifest, filePath }) {
    if (!manifest && filePath) manifest = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    if (!manifest || manifest.format !== 'dsh-creator-project' || !manifest.project) {
      throw new CreatorError('不是有效的 dsh-creator 项目导出文件', 'IMPORT_INVALID')
    }
    const p = clone(manifest.project)
    p.id = uid('proj')
    p.title = `${p.title} (导入)`
    p.updatedAt = nowIso()
    this.store.putProject(p)
    const idMap = new Map()
    for (const a of manifest.assets || []) {
      const newId = uid('asset')
      idMap.set(a.id, newId)
      const na = { ...clone(a), id: newId, projectId: p.id }
      if (na.filePath && fs.existsSync(na.filePath)) {
        const ext = path.extname(na.filePath)
        const dest = path.join(this.projectDir(p.id), 'media', `${newId}${ext}`)
        fs.copyFileSync(na.filePath, dest)
        na.filePath = dest
      } else {
        na.filePath = ''
      }
      this.store.putAsset(na)
    }
    return this.getProjectSnapshot({ projectId: p.id })
  }

  // ---------------------------------------------------------------------------
  // Script & stage gate
  // ---------------------------------------------------------------------------

  touchesScriptBody(patch) {
    if (patch.logline !== undefined || patch.synopsis !== undefined || patch.scriptText !== undefined || patch.episodes !== undefined) return true
    return false
  }

  async updateScript({ projectId, patch = {}, by = 'user' }) {
    const p = this.store.getProject(projectId)
    const before = clone(p.script)
    const wasConfirmed = isScriptConfirmed(p)
    const bodyChanged = this.touchesScriptBody(patch)

    const applyFields = (targetScript) => {
      if (patch.logline !== undefined) targetScript.logline = String(patch.logline)
      if (patch.synopsis !== undefined) targetScript.synopsis = String(patch.synopsis)
      if (patch.scriptText !== undefined) targetScript.scriptText = String(patch.scriptText)
      if (patch.characters !== undefined) targetScript.characters = clone(patch.characters)
      if (patch.scenes !== undefined) targetScript.scenes = clone(patch.scenes)
      if (patch.episodes !== undefined) {
        targetScript.episodes = clone(patch.episodes).map((ep, i) => ({
          id: ep.id || uid('ep'),
          title: ep.title || `第 ${i + 1} 集`,
          summary: ep.summary || '',
          scriptText: ep.scriptText || '',
        }))
      }
    }
    applyFields(p.script)
    if (bodyChanged) {
      p.scriptVersion += 1
      p.scriptConfirmed = false
      this._pausePendingMediaNodes(p, '剧本已修改，媒体制作暂停')
    }
    this.rebuildWorkGraph(p)
    this.store.putProject(p)

    let reviewId = null
    if (by === 'agent') {
      const rev = this.store.putReview({
        id: uid('rev'),
        projectId,
        kind: 'text',
        targetType: 'script',
        targetId: projectId,
        title: 'Agent 修改剧本',
        summary: patch.summaryNote || '修改了剧本/梗概/分集内容',
        beforeText: formatScriptSummary(before),
        afterText: formatScriptSummary(p.script),
        status: 'pending',
        locator: { tab: 'script', targetId: projectId },
        undoPatch: { type: 'restoreScript', script: before, scriptConfirmed: wasConfirmed },
        createdAt: nowIso(),
      })
      reviewId = rev.id
    }
    return {
      script: clone(p.script),
      scriptVersion: p.scriptVersion,
      scriptConfirmed: isScriptConfirmed(p),
      pausedForScriptEdit: bodyChanged && p.requireScriptConfirmation,
      reviewId,
    }
  }

  async confirmScript({ projectId }) {
    const p = this.store.getProject(projectId)
    const hasContent = p.script.scriptText.trim() || p.script.episodes.some(e => e.scriptText.trim() || e.summary.trim()) || p.storyboard.length
    if (!hasContent) throw new CreatorError('剧本还是空的：请先编写或让 Agent 生成剧本，再确认进入制作。', 'SCRIPT_EMPTY')
    p.scriptConfirmed = true
    p.confirmedScriptVersion = p.scriptVersion
    for (const n of p.workGraph || []) {
      if (n.holdReason === '剧本已修改，媒体制作暂停' && n.status === 'paused') {
        n.status = 'ready'
        n.holdReason = ''
      }
    }
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    return { scriptConfirmed: true, scriptVersion: p.scriptVersion, productionStage: 'production', project: clone(p) }
  }

  async returnToScript({ projectId }) {
    const p = this.store.getProject(projectId)
    p.scriptConfirmed = false
    for (const job of this.store.projectJobs(projectId)) {
      if (job.status === 'running' || job.status === 'queued') {
        if (job.type === 'shot_video' || job.type === 'shot_image' || job.type === 'anchors') {
          await this.cancelJob({ jobId: job.id, markPaused: true })
        }
      }
    }
    this._pausePendingMediaNodes(p, '返回剧本阶段，媒体制作暂停')
    for (const n of p.workGraph || []) {
      if (n.key?.startsWith('video_') && (n.status === 'paused' || n.status === 'ready')) {
        n.status = 'paused'
        n.holdReason = '返回剧本阶段'
      }
    }
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    return { scriptConfirmed: false, productionStage: 'script', project: clone(p) }
  }

  assertCanProduceMedia(p) {
    if (!canProduceMedia(p)) {
      throw new CreatorError('当前处于剧本确认阶段：请先在蓝图点击「确认剧本并允许制作」后再生成图片/视频。确认绑定当前剧本版本，修改剧本稿会再次暂停。', 'SCRIPT_CONFIRMATION_REQUIRED')
    }
  }

  async generateScript({ projectId, prompt = '', episodeCount, durationTargetSec, by = 'user' }, exec = {}) {
    const p = this.store.getProject(projectId)
    const assets = this.store.projectAssets(projectId)
    const analyzed = assets.filter(a => a.analysis?.summary).slice(0, 12).map(a => `- 素材「${a.name}」(${Math.round(a.durationSec || 0)}s): ${a.analysis.summary}${a.analysis.transcript ? ' | 人声:' + String(a.analysis.transcript).slice(0, 300) : ''}`).join('\n')
    const defaultCount = episodeCount || (p.kind === 'short_drama' ? 3 : 1)
    const sys = [
      '你是资深短剧编剧与视频导演（Creator Screenwriter Specialist），运行在 DeepSeek Harness 视频创作插件中。',
      '只输出一个严格合法的 JSON 对象，不要任何 Markdown 代码块或额外说明。',
      'JSON 结构：{"title":"项目名","logline":"一句话梗概","synopsis":"故事简介","characters":[{"name":"角色名","role":"主角/反派/配角","appearance":"外貌服装细节(用于跨镜一致性)","personality":"性格","anchorPrompt":"角色锚点立绘英文提示词,纯色背景全身照"}],"scenes":[{"name":"场景名","description":"环境光线氛围","anchorPrompt":"空镜场景基准图英文提示词"}],"episodes":[{"title":"分集标题","summary":"本集梗概","scriptText":"完整剧本稿，包含场次、景别、动作、台词、情绪与时长提示"}]}',
      '短剧要求：前三秒钩子、强冲突、明确情绪曲线；台词口语化有记忆点。',
    ].join('\n')
    const userPrompt = [
      `创作目标：${prompt || p.goal || '创作一个吸引人的短片'}`,
      `类型：${p.kind}，画幅：${p.ratio}，分辨率：${p.resolution}，视觉风格：${p.style || '电影感'}`,
      `分集数量：${defaultCount}，目标总时长约 ${durationTargetSec || (p.presentation?.durationTargetSec || 45)} 秒`,
      analyzed ? `已理解的参考素材：\n${analyzed}` : '',
    ].filter(Boolean).join('\n')

    const budgeted = applyContextBudget([{ role: 'user', content: userPrompt }], this.settings)
    const res = await completeChat(this.ctx, this.settings, { system: sys, messages: budgeted.messages, temperature: 0.8, maxTokens: 8192, jsonMode: true, signal: exec.signal })
    const parsed = extractJson(res.text)
    if (!parsed) throw new CreatorError('模型未返回可解析的剧本 JSON，请重试或在提示中明确要求 JSON 格式。', 'SCRIPT_JSON_INVALID')

    const characters = (Array.isArray(parsed.characters) ? parsed.characters : []).slice(0, 20).map(c => ({
      id: uid('char'),
      name: String(c.name || '角色'),
      role: String(c.role || ''),
      appearance: String(c.appearance || ''),
      personality: String(c.personality || ''),
      anchorPrompt: String(c.anchorPrompt || `${c.name}, ${c.appearance || ''}, full body character reference sheet, clean plain background, high consistency`),
      anchorAssetId: c.anchorAssetId || '',
    }))
    const scenes = (Array.isArray(parsed.scenes) ? parsed.scenes : []).slice(0, 30).map(s => ({
      id: uid('scene'),
      name: String(s.name || '场景'),
      description: String(s.description || ''),
      anchorPrompt: String(s.anchorPrompt || `${s.name}, ${s.description || ''}, wide establishing shot, cinematic lighting, no people`),
      anchorAssetId: s.anchorAssetId || '',
    }))
    const episodes = (Array.isArray(parsed.episodes) && parsed.episodes.length ? parsed.episodes : [{ title: '正片', summary: parsed.logline || prompt, scriptText: res.text }]).map((ep, i) => ({
      id: uid('ep'),
      title: String(ep.title || `第 ${i + 1} 集`),
      summary: String(ep.summary || ''),
      scriptText: String(ep.scriptText || ep.summary || ''),
    }))
    const nextScript = {
      logline: String(parsed.logline || ''),
      synopsis: String(parsed.synopsis || ''),
      scriptText: episodes.map(e => `## ${e.title}\n\n${e.scriptText}`).join('\n\n'),
      characters,
      scenes,
      episodes,
    }
    const before = clone(p.script)
    const wasConfirmed = isScriptConfirmed(p)
    p.script = nextScript
    if (parsed.title && (!p.title || p.title === '未命名创作项目' || p.title.length < 4)) p.title = String(parsed.title).slice(0, 40)
    p.scriptVersion += 1
    p.scriptConfirmed = false
    this._pausePendingMediaNodes(p, '剧本已更新，需重新确认')
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    void wasConfirmed

    let reviewId = null
    if (by === 'agent') {
      const rev = this.store.putReview({
        id: uid('rev'), projectId, kind: 'text', targetType: 'script', targetId: projectId,
        title: 'Agent 创作/重写剧本',
        summary: `生成 ${episodes.length} 集、${characters.length} 个角色、${scenes.length} 个场景`,
        beforeText: formatScriptSummary(before),
        afterText: formatScriptSummary(nextScript),
        status: 'pending',
        locator: { tab: 'script', targetId: projectId },
        undoPatch: { type: 'restoreScript', script: before, scriptConfirmed: wasConfirmed },
        createdAt: nowIso(),
      })
      reviewId = rev.id
    }
    return { ok: true, script: nextScript, characters: characters.length, episodes: episodes.length, scriptConfirmed: false, needsScriptConfirmation: p.requireScriptConfirmation, reviewId }
  }

  // ---------------------------------------------------------------------------
  // Storyboard (shot splits do NOT break script confirmation)
  // ---------------------------------------------------------------------------

  async generateStoryboard({ projectId, episodeId, shotCount, mode = 'replace', by = 'user' }, exec = {}) {
    const p = this.store.getProject(projectId)
    const eps = episodeId ? p.script.episodes.filter(e => e.id === episodeId) : p.script.episodes
    const scriptSource = (eps.length ? eps.map(e => `【${e.title}】${e.summary}\n${e.scriptText}`).join('\n\n') : p.script.scriptText || p.goal)
    if (!scriptSource.trim()) throw new CreatorError('请先生成或填写剧本，再拆分分镜。', 'SCRIPT_EMPTY')

    const charList = p.script.characters.map(c => `- ${c.name}(${c.id}): ${c.appearance}`).join('\n')
    const sceneList = p.script.scenes.map(s => `- ${s.name}(${s.id}): ${s.description}`).join('\n')
    const sys = [
      '你是视频导演与分镜师（Creator Director Specialist），负责把剧本拆成可直接拍摄/生成的分镜表。',
      '只输出严格 JSON：{"shots":[{"episodeIndex":0,"title":"镜头标题","sceneName":"场景名","characterNames":["角色名"],"shotType":"远景/全景/中景/近景/特写","cameraMovement":"固定/推镜/拉镜/摇镜/移镜/跟拍","durationSec":5,"description":"镜头画面与调度说明","imagePrompt":"英文分镜首帧提示词，包含角色外貌特征与场景光线，保证一致性","videoPrompt":"英文镜头运动提示词，使用 [图1]、[图2] 引用参考图（顺序：角色/场景基准图），描述主体动作与运镜","negativePrompt":"negative prompt","dialogue":"角色台词（可空）","narration":"旁白（可空）","subtitle":"本镜屏幕字幕文案（简洁无表情）"}]}',
      '单镜时长建议 4-10 秒，动作连贯，避免一个镜头塞入过多场景转换。字幕文案口语精炼，不加 emoji。',
    ].join('\n')
    const userPrompt = [
      `项目风格：${p.style || '电影感'}，画幅 ${p.ratio}，目标分镜数：${shotCount || '按剧情合理拆分（建议 8-20 镜）'}`,
      `角色表：\n${charList || '（未指定，可从剧本提炼）'}`,
      `场景表：\n${sceneList || '（未指定，可从剧本提炼）'}`,
      `剧本内容：\n${scriptSource.slice(0, 24000)}`,
    ].join('\n')
    const res = await completeChat(this.ctx, this.settings, { system: sys, messages: [{ role: 'user', content: userPrompt }], temperature: 0.7, maxTokens: 8192, jsonMode: true, signal: exec.signal })
    const parsed = extractJson(res.text)
    if (!parsed || !Array.isArray(parsed.shots)) throw new CreatorError('分镜 JSON 解析失败，请重试。', 'STORYBOARD_JSON_INVALID')

    const beforeShots = clone(p.storyboard)
    const findChar = name => p.script.characters.find(c => c.name === name || (name && c.name.includes(name)))
    const findScene = name => p.script.scenes.find(s => s.name === name || (name && s.name.includes(name)))
    const newShots = parsed.shots.slice(0, 80).map((sh, i) => {
      const chars = (sh.characterNames || []).map(findChar).filter(Boolean)
      const scene = findScene(sh.sceneName)
      // R2V reference order: storyboard -> lineup -> character -> scene -> prop
      const refAssetIds = [
        ...chars.map(c => c.anchorAssetId).filter(Boolean),
        ...(scene?.anchorAssetId ? [scene.anchorAssetId] : []),
      ]
      const durationSec = Math.max(3, Math.min(15, Number(sh.durationSec) || 5))
      return {
        id: uid('shot'),
        index: (mode === 'append' ? p.storyboard.length : 0) + i + 1,
        episodeId: eps[sh.episodeIndex || 0]?.id || eps[0]?.id || '',
        sceneId: scene?.id || '',
        sceneName: scene?.name || sh.sceneName || '',
        characterIds: chars.map(c => c.id),
        title: String(sh.title || `镜头 ${i + 1}`),
        shotType: String(sh.shotType || '中景'),
        cameraMovement: String(sh.cameraMovement || '固定'),
        durationSec,
        description: String(sh.description || ''),
        imagePrompt: String(sh.imagePrompt || `${sh.description || sh.title}, ${p.style || 'cinematic'}, ${p.ratio} aspect ratio`),
        videoPrompt: String(sh.videoPrompt || `${sh.description || ''}, camera ${sh.cameraMovement || 'static'}`),
        negativePrompt: String(sh.negativePrompt || 'low quality, watermark, blurry, text artifacts'),
        dialogue: String(sh.dialogue || ''),
        narration: String(sh.narration || ''),
        subtitle: String(sh.subtitle || sh.dialogue || sh.narration || ''),
        imageAssetId: '',
        videoAssetId: '',
        narrationAssetId: '',
        refAssetIds,
        status: 'draft',
      }
    })
    if (mode === 'append') p.storyboard = [...p.storyboard, ...newShots]
    else if (mode === 'merge') {
      // Keep existing generated media where index overlaps.
      const merged = newShots.map((sh, i) => ({ ...sh, imageAssetId: p.storyboard[i]?.imageAssetId || '', videoAssetId: p.storyboard[i]?.videoAssetId || '' }))
      p.storyboard = merged
    } else p.storyboard = newShots
    p.storyboard.forEach((s, i) => { s.index = i + 1 })
    // Shot splits intentionally do NOT increment scriptVersion or clear confirmation.
    this.rebuildWorkGraph(p)
    this.store.putProject(p)

    let reviewId = null
    if (by === 'agent') {
      const rev = this.store.putReview({
        id: uid('rev'), projectId, kind: 'text', targetType: 'storyboard', targetId: projectId,
        title: 'Agent 拆分分镜',
        summary: `拆分为 ${p.storyboard.length} 个镜头`,
        beforeText: `原 ${beforeShots.length} 个镜头`,
        afterText: p.storyboard.slice(0, 20).map(s => `${s.index}. ${s.title} (${s.durationSec}s, ${s.shotType})`).join('\n'),
        status: 'pending',
        locator: { tab: 'storyboard' },
        undoPatch: { type: 'restoreStoryboard', storyboard: beforeShots },
        createdAt: nowIso(),
      })
      reviewId = rev.id
    }
    return { ok: true, shots: p.storyboard.length, storyboard: clone(p.storyboard), reviewId }
  }

  async updateShot({ projectId, shotId, patch = {}, by = 'user' }) {
    const p = this.store.getProject(projectId)
    const shot = p.storyboard.find(s => s.id === shotId)
    if (!shot) throw new CreatorError(`镜头不存在: ${shotId}`, 'SHOT_NOT_FOUND')
    const before = clone(shot)
    const fields = ['title', 'description', 'shotType', 'cameraMovement', 'imagePrompt', 'videoPrompt', 'negativePrompt', 'dialogue', 'narration', 'subtitle', 'durationSec', 'refAssetIds']
    for (const k of fields) if (patch[k] !== undefined) shot[k] = patch[k]
    if (patch.durationSec !== undefined) shot.durationSec = Math.max(1, Number(patch.durationSec) || 5)
    // Note: duration/prompt edits do not reset script confirmation; if video prompt/duration changed after video generated, mark node ready for refresh.
    if ((patch.videoPrompt !== undefined || patch.durationSec !== undefined) && shot.videoAssetId) {
      const vn = (p.workGraph || []).find(n => n.key === `video_${shot.id}`)
      if (vn) { vn.status = 'ready'; vn.holdReason = ''; }
    }
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    let reviewId = null
    if (by === 'agent') {
      const rev = this.store.putReview({
        id: uid('rev'), projectId, kind: 'text', targetType: 'shot', targetId: shotId,
        title: `Agent 修改镜头 ${shot.index}「${shot.title}」`,
        summary: Object.keys(patch).join('、'),
        beforeText: JSON.stringify({ imagePrompt: before.imagePrompt, videoPrompt: before.videoPrompt, subtitle: before.subtitle, durationSec: before.durationSec }, null, 2),
        afterText: JSON.stringify({ imagePrompt: shot.imagePrompt, videoPrompt: shot.videoPrompt, subtitle: shot.subtitle, durationSec: shot.durationSec }, null, 2),
        status: 'pending',
        locator: { tab: 'storyboard', targetId: shotId },
        undoPatch: { type: 'restoreShot', shot: before },
        createdAt: nowIso(),
      })
      reviewId = rev.id
    }
    return { shot: clone(shot), reviewId }
  }

  async deleteShot({ projectId, shotId }) {
    const p = this.store.getProject(projectId)
    p.storyboard = p.storyboard.filter(s => s.id !== shotId)
    p.storyboard.forEach((s, i) => { s.index = i + 1 })
    p.timeline.clips = p.timeline.clips.filter(c => c.shotId !== shotId)
    reflowTimeline(p.timeline)
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    return { ok: true, shotCount: p.storyboard.length }
  }

  async batchShotPrompts({ projectId, styleHint = '' }) {
    const p = this.store.getProject(projectId)
    if (!p.storyboard.length) throw new CreatorError('请先拆分分镜', 'NO_SHOTS')
    for (const sh of p.storyboard) {
      const chars = p.script.characters.filter(c => sh.characterIds.includes(c.id))
      const scene = p.script.scenes.find(s => s.id === sh.sceneId)
      sh.imagePrompt = `${chars.map(c => `${c.name} (${c.appearance})`).join(', ')}, ${sh.description}, scene: ${scene ? scene.description : sh.sceneName}, ${sh.shotType}, ${sh.cameraMovement}, ${p.style || styleHint || 'cinematic lighting, high detail'}`
    }
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    return { updated: p.storyboard.length, storyboard: clone(p.storyboard) }
  }

  // ---------------------------------------------------------------------------
  // Assets, vault & source intelligence
  // ---------------------------------------------------------------------------

  async importAssetFromPath({ projectId, filePath, name, kind, analyze = false }) {
    this.store.getProject(projectId)
    const resolved = path.resolve(filePath)
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      throw new CreatorError(`文件不存在: ${resolved}`, 'FILE_NOT_FOUND')
    }
    const assetKind = kind || mediaKindOf(resolved)
    const ext = path.extname(resolved)
    const assetId = uid('asset')
    const dest = path.join(this.projectDir(projectId), 'media', `${assetId}${ext}`)
    const srcStat = fs.statSync(resolved)
    if (srcStat.size > 2 * 1024 * 1024 * 1024) throw new CreatorError('单个素材不能超过 2GB', 'ASSET_TOO_LARGE')
    fs.copyFileSync(resolved, dest)
    return this._registerAssetFile({ projectId, assetId, filePath: dest, name: name || path.basename(resolved), kind: assetKind, origin: 'import', analyze })
  }

  async importAssetFromFolder({ projectId, folderPath, limit = 40 }) {
    const resolved = path.resolve(folderPath)
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) throw new CreatorError(`文件夹不存在: ${resolved}`)
    const entries = fs.readdirSync(resolved).slice(0, limit)
    const imported = []
    for (const name of entries) {
      const fp = path.join(resolved, name)
      if (fs.statSync(fp).isFile() && mediaKindOf(fp) !== 'file') {
        try {
          const r = await this.importAssetFromPath({ projectId, filePath: fp })
          imported.push(r.asset)
        } catch { /* skip bad file */ }
      }
    }
    return { imported: imported.length, assets: imported }
  }

  async importAssetFromUrl({ projectId, url, name }) {
    this.store.getProject(projectId)
    const u = new URL(url)
    if (!['http:', 'https:'].includes(u.protocol)) throw new CreatorError('仅支持 http/https 链接', 'URL_SCHEME_INVALID')
    const res = await fetch(u, { redirect: 'follow' })
    if (!res.ok) throw new CreatorError(`链接下载失败 HTTP ${res.status}`, 'URL_DOWNLOAD_FAILED')
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 1024 * 1024 * 1024) throw new CreatorError('链接素材超过 1GB 限制')
    let ext = path.extname(u.pathname)
    if (!ext || ext.length > 6) {
      const ct = res.headers.get('content-type') || ''
      ext = ct.includes('video') ? '.mp4' : ct.includes('image') ? '.jpg' : ct.includes('audio') ? '.mp3' : '.bin'
    }
    const assetId = uid('asset')
    const dest = path.join(this.projectDir(projectId), 'media', `${assetId}${ext}`)
    fs.writeFileSync(dest, buf)
    const cleanName = name || path.basename(decodeURIComponent(u.pathname)) || `link-${assetId}`
    return this._registerAssetFile({ projectId, assetId, filePath: dest, name: cleanName, kind: mediaKindOf(dest), origin: 'url' })
  }

  async uploadAsset({ projectId, filename, buffer }) {
    this.store.getProject(projectId)
    const safeBase = path.basename(filename || 'upload.bin').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    const ext = path.extname(safeBase) || '.bin'
    const assetId = uid('asset')
    const dest = path.join(this.projectDir(projectId), 'media', `${assetId}${ext}`)
    fs.writeFileSync(dest, buffer)
    return this._registerAssetFile({ projectId, assetId, filePath: dest, name: safeBase, kind: mediaKindOf(dest), origin: 'upload' })
  }

  async _registerAssetFile({ projectId, assetId, filePath, name, kind, origin, analyze = false }) {
    const asset = {
      id: assetId, projectId, name, kind, origin, filePath,
      createdAt: nowIso(), updatedAt: nowIso(),
      tags: [], prompt: '', model: '',
      durationSec: 0, width: 0, height: 0, hasAudio: false,
      analysis: null, keyframes: [], sourceUrl: '',
      reviewStatus: origin === 'generated' ? 'pending' : 'manual',
    }
    try {
      const info = await probeMedia(filePath, this.settings)
      Object.assign(asset, { durationSec: info.durationSec, width: info.width, height: info.height, hasAudio: info.hasAudio })
    } catch { /* keep zeros */ }
    if ((asset.kind === 'video' || asset.kind === 'image') && asset.width > 0) {
      try {
        const thumb = path.join(this.projectDir(projectId), 'frames', `${assetId}_cover.jpg`)
        await extractFrame(filePath, thumb, Math.min(1, (asset.durationSec || 1) * 0.15), this.settings)
        asset.thumbnailFile = thumb
      } catch { /* optional */ }
    }
    this.store.putAsset(asset)
    if (analyze) {
      // Fire-and-forget background understanding; errors are recorded on asset.
      this.analyzeAsset({ assetId }).catch(() => {})
    }
    return { asset: this.publicAsset(asset) }
  }

  listAssets({ projectId, kind, query, tag } = {}) {
    let list = this.store.projectAssets(projectId).map(a => this.publicAsset(a))
    if (kind) list = list.filter(a => a.kind === kind)
    if (tag) list = list.filter(a => (a.tags || []).includes(tag))
    if (query) {
      const q = query.toLowerCase()
      list = list.filter(a => `${a.name} ${a.prompt} ${a.tags?.join(' ')} ${a.analysis?.summary || ''} ${a.analysis?.transcript || ''}`.toLowerCase().includes(q))
    }
    return { assets: list }
  }

  updateAsset({ assetId, patch = {} }) {
    const a = this.store.getAsset(assetId)
    if (patch.name !== undefined) a.name = String(patch.name).slice(0, 120)
    if (patch.tags !== undefined) {
      const raw = Array.isArray(patch.tags) ? patch.tags : String(patch.tags).split(/[,，\s]+/)
      a.tags = raw.map(s => String(s).trim()).filter(Boolean).slice(0, 20)
    }
    if (patch.prompt !== undefined) a.prompt = String(patch.prompt)
    this.store.putAsset(a)
    return { asset: this.publicAsset(a) }
  }

  /** Serializable model capability matrix for the settings UI and preflight hints. */
  capabilityMatrix() {
    return {
      r2vReferenceOrder: R2V_REFERENCE_ORDER,
      ratios: Object.keys(RATIO_DIMENSIONS),
      resolutions: Object.keys(RESOLUTION_SCALES),
      video: VIDEO_CAPABILITY_RULES.map(r => ({
        label: r.label,
        match: String(r.match),
        protocols: r.protocols,
        modes: r.modes,
        durations: r.durations || null,
        minDuration: r.minDuration || null,
        maxDuration: r.maxDuration || null,
        resolutions: r.resolutions || null,
        ratios: r.ratios || null,
        maxRefImages: r.maxRefImages,
      })),
      subtitleDefault: clone(DEFAULT_SUBTITLE_STYLE),
      priceTable: clone(PRICE_TABLE),
      templates: this.listTemplates(),
    }
  }

  /** Live Agent run state (tool steps and streamed text) for the AgentDock activity feed. */
  chatState({ projectId }) {
    const live = this.chatLive.get(projectId)
    return {
      running: Boolean(live?.running),
      steps: live?.steps || [],
      text: live?.text || '',
      startedAt: live?.startedAt || 0,
    }
  }

  /** Run one long creative step as a tracked background job so the UI can show progress. */
  startStep({ projectId, step, args = {} }) {
    this.store.getProject(projectId)
    const defs = {
      script: { label: 'AI 编剧：生成剧本', run: ctx => this.generateScript({ projectId, ...args, by: 'user' }, ctx) },
      storyboard: { label: 'AI 导演：拆分分镜', run: ctx => this.generateStoryboard({ projectId, ...args, by: 'user' }, ctx) },
      analyze: { label: '素材理解（关键帧 VLM + ASR）', run: ctx => this.analyzeSources({ projectId }, ctx) },
      roughcut: { label: 'AI 剪辑导演：生成高光剪辑方案', run: ctx => this.planRoughCut({ projectId, ...args, by: 'user' }, ctx) },
    }
    const def = defs[step]
    if (!def) throw new CreatorError(`未知步骤: ${step}`, 'UNKNOWN_STEP')
    const job = this.startJob({ projectId, type: `step_${step}`, label: def.label }, async ctx => def.run(ctx))
    return { job }
  }

  applyTemplate({ projectId, templateId }) {
    const p = this.store.getProject(projectId)
    const tpl = this.listTemplates().find(x => x.id === templateId)
    if (!tpl) throw new CreatorError(`模板不存在: ${templateId}`, 'TEMPLATE_NOT_FOUND')
    p.ratio = tpl.ratio || p.ratio
    p.resolution = tpl.resolution || p.resolution
    p.style = tpl.style || p.style
    if (!p.goal && tpl.scriptSeed) p.goal = tpl.scriptSeed
    if (tpl.presentation) p.presentation = clone(tpl.presentation)
    this.store.putProject(p)
    return { project: clone(p), template: tpl }
  }

  deleteRender({ projectId, renderId }) {
    const r = this.store.state.renders[renderId]
    if (!r || r.projectId !== projectId) throw new CreatorError(`成片记录不存在: ${renderId}`, 'RENDER_NOT_FOUND')
    const dir = path.join(this.projectDir(projectId), 'renders', renderId)
    try { fs.rmSync(dir, { recursive: true, force: true }) } catch { /* record removal proceeds even if files are locked */ }
    delete this.store.state.renders[renderId]
    this.store.save()
    this.store.notify(projectId, 'render-deleted')
    return { deleted: renderId }
  }

  async deleteAsset({ projectId, assetId }) {
    const p = this.store.getProject(projectId)
    this.store.getAsset(assetId)
    for (const sh of p.storyboard) {
      if (sh.imageAssetId === assetId) sh.imageAssetId = ''
      if (sh.videoAssetId === assetId) sh.videoAssetId = ''
      if (sh.narrationAssetId === assetId) sh.narrationAssetId = ''
    }
    for (const c of p.script.characters) if (c.anchorAssetId === assetId) c.anchorAssetId = ''
    for (const s of p.script.scenes) if (s.anchorAssetId === assetId) s.anchorAssetId = ''
    p.timeline.clips = p.timeline.clips.filter(c => c.assetId !== assetId)
    p.timeline.audioTracks = p.timeline.audioTracks.filter(a => a.assetId !== assetId)
    reflowTimeline(p.timeline)
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    delete this.store.state.assets[assetId]
    this.store.save()
    this.store.notify(projectId, 'asset-deleted')
    return { deleted: assetId }
  }

  async analyzeAsset({ assetId, withTranscript = true }, exec = {}) {
    const a = this.store.getAsset(assetId)
    const asrProf = findProfile(this.settings, 'asr')
    let transcript = a.analysis?.transcript || ''
    let transcriptSegments = a.analysis?.transcriptSegments || []
    let frames = []

    if (a.kind === 'video' || a.kind === 'audio') {
      if (!frames.length) {
        frames = []
        const n = a.kind === 'video' ? 4 : 0
        for (let i = 0; i < n; i++) {
          const t = Math.max(0.1, (a.durationSec || 10) * ((i + 0.5) / n))
          const fp = path.join(this.projectDir(a.projectId), 'frames', `${a.id}_kf${i}.jpg`)
          try { await extractFrame(a.filePath, fp, t, this.settings); frames.push(fp) } catch { /* ignore */ }
        }
      }
      if (withTranscript && a.hasAudio && asrProf && !transcript) {
        try {
          const tr = await transcribeAudio(asrProf, this.settings, a.filePath, { signal: exec.signal })
          transcript = tr.text
          transcriptSegments = tr.segments || []
        } catch (err) {
          a.analysis = { ...(a.analysis || {}), asrError: err.message }
        }
      }
    } else if (a.kind === 'image') {
      frames = [a.filePath]
    }

    let vlm = null
    if (frames.length) {
      try {
        const vPrompt = [
          `这是${a.kind === 'image' ? '图片素材' : `视频《${a.name}》的第 ${frames.length} 张关键帧`}（总时长 ${Math.round(a.durationSec || 0)} 秒）。`,
          transcript ? `伴随语音识别文本：「${transcript.slice(0, 1500)}」` : '无人声转写文本。',
          '请输出严格 JSON：{"summary":"这段素材讲了什么、画面主体与高光点（100字内）","tags":["标签1","标签2","标签3"],"mood":"情绪基调","suggestedSegments":[{"start":0,"end":10,"reason":"入选理由","score":0.9}],"hasSpeech":false}',
        ].join('\n')
        const r = await completeVlm(this.ctx, this.settings, { prompt: vPrompt, imagePaths: frames, jsonMode: true, signal: exec.signal })
        vlm = extractJson(r.text) || { summary: r.text.slice(0, 400), tags: [] }
      } catch (err) {
        a.analysis = { ...(a.analysis || {}), vlmError: err.message, transcript, transcriptSegments }
      }
    }
    a.keyframes = frames
    a.analysis = {
      ...(a.analysis || {}),
      ...(vlm || {}),
      transcript,
      transcriptSegments,
      vlmConfigured: Boolean(vlm || findProfile(this.settings, 'vlm')),
      analyzedAt: nowIso(),
    }
    a.tags = Array.from(new Set([...(a.tags || []), ...(a.analysis.tags || [])])).slice(0, 20)
    this.store.putAsset(a)
    return { asset: this.publicAsset(a) }
  }

  async analyzeSources({ projectId }, exec = {}) {
    const assets = this.store.projectAssets(projectId).filter(a => a.kind === 'video' || a.kind === 'audio' || a.kind === 'image')
    const results = []
    for (const a of assets.slice(0, 20)) {
      try { results.push(await this.analyzeAsset({ assetId: a.id }, exec)) }
      catch (err) { results.push({ assetId: a.id, error: err.message }) }
    }
    return { analyzed: results.length, results }
  }

  async planRoughCut({ projectId, goal = '', targetDurationSec = 60, by = 'user' }, exec = {}) {
    const p = this.store.getProject(projectId)
    const media = this.store.projectAssets(projectId).filter(a => a.kind === 'video' || a.kind === 'image')
    if (!media.length) throw new CreatorError('请先在资产库导入视频/图片素材，再进行素材理解与剪辑。', 'NO_SOURCE_MEDIA')

    let picks = null
    const summaries = media.slice(0, 20).map((a) => {
      const segs = a.analysis?.suggestedSegments || []
      return `资产 ${a.id}「${a.name}」(${a.kind}, ${(a.durationSec || 10).toFixed(1)}s): ${a.analysis?.summary || '尚未生成 AI 摘要'} | 推荐片段: ${JSON.stringify(segs.slice(0, 4))} | 人声: ${(a.analysis?.transcript || '').slice(0, 240)}`
    }).join('\n')

    if (summaries.includes('尚未生成 AI 摘要') || media.some(a => a.analysis?.summary)) {
      try {
        const sys = `你是 AI 剪辑导演（Creator AI Editing Director）。根据素材理解结果与剪辑目标挑选精彩时刻并编排时间线。只输出严格 JSON：{"clips":[{"assetId":"...","sourceStart":0,"duration":6,"reason":"选择原因","subtitle":"对应的屏幕字幕（简洁短句，无表情）","transition":false}],"title":"成片标题"}。时间不得超出素材时长，图片片段 sourceStart=0。总时长接近目标时长。`
        const user = `剪辑目标：${goal || p.goal || '剪出最精彩的内容合集'}\n目标时长：${targetDurationSec} 秒\n素材理解：\n${summaries}`
        const r = await completeChat(this.ctx, this.settings, { system: sys, messages: [{ role: 'user', content: user }], temperature: 0.5, maxTokens: 4096, jsonMode: true, signal: exec.signal })
        picks = extractJson(r.text)
      } catch { picks = null }
    }
    if (!picks?.clips?.length) {
      // Deterministic fallback: use suggestedSegments or split evenly across assets.
      const out = []
      let budget = targetDurationSec
      for (const a of media) {
        if (budget <= 2) break
        const segs = a.analysis?.suggestedSegments?.length ? a.analysis.suggestedSegments : [{ start: 0, end: a.durationSec || 8, reason: '自动选取', score: 0.6 }]
        for (const s of segs.slice(0, 3)) {
          if (budget <= 2) break
          const dur = Math.max(2, Math.min(budget, Math.min(s.end - s.start || 6, 8)))
          out.push({ assetId: a.id, sourceStart: s.start || 0, duration: dur, reason: s.reason, subtitle: (s.text || '').slice(0, 40), transition: out.length > 0 })
          budget -= dur
        }
      }
      picks = { clips: out }
    }

    const beforeTl = clone(p.timeline)
    const baseStart = p.timeline.clips.length
    for (const c of picks.clips) {
      const a = this.store.state.assets[c.assetId]
      if (!a) continue
      const dur = Math.max(1, Math.min(Number(c.duration) || 5, (a.durationSec || Number(c.duration) || 5) - (Number(c.sourceStart) || 0) || 5))
      p.timeline.clips.push({
        id: uid('clip'),
        trackId: 'video',
        assetId: a.id,
        label: a.name,
        start: 0,
        duration: a.kind === 'image' ? Math.min(Number(c.duration) || 4, 8) : Math.max(1, dur),
        sourceStart: Math.max(0, Number(c.sourceStart) || 0),
        volume: 1,
        transitionIn: Boolean(c.transition),
        transitionDuration: 0.4,
        note: c.reason || '',
      })
      if (c.subtitle) {
        const clip = p.timeline.clips[p.timeline.clips.length - 1]
        // Subtitle start/end are computed after reflow below.
        clip._subtitle = String(c.subtitle)
      }
    }
    reflowTimeline(p.timeline)
    // Generate subtitles for newly added clips with _subtitle.
    for (const clip of p.timeline.clips.slice(baseStart)) {
      if (clip._subtitle) {
        p.timeline.subtitles.push({ id: uid('sub'), clipId: clip.id, start: clip.start + 0.1, end: clip.start + clip.duration - 0.1, text: clip._subtitle })
        delete clip._subtitle
      }
    }
    this.rebuildWorkGraph(p)
    this.store.putProject(p)

    let reviewId = null
    if (by === 'agent') {
      const rev = this.store.putReview({
        id: uid('rev'), projectId, kind: 'text', targetType: 'timeline', targetId: projectId,
        title: 'Agent 编排剪辑方案',
        summary: `向时间线新增 ${p.timeline.clips.length - baseStart} 个片段`,
        beforeText: `原时间线 ${beforeTl.clips.length} 个片段`,
        afterText: p.timeline.clips.slice(baseStart).map(c => `${c.label} ${c.duration}s`).join('\n'),
        status: 'pending', locator: { tab: 'timeline' },
        undoPatch: { type: 'restoreTimeline', timeline: beforeTl },
        createdAt: nowIso(),
      })
      reviewId = rev.id
    }
    return { ok: true, added: p.timeline.clips.length - baseStart, totalDurationSec: timelineDuration(p.timeline), reviewId }
  }

  // ---------------------------------------------------------------------------
  // Model generation (paid confirmation + async jobs)
  // ---------------------------------------------------------------------------

  _jobSummary(j) {
    return { id: j.id, projectId: j.projectId, type: j.type, label: j.label, status: j.status, progress: j.progress, stage: j.stage, targetId: j.targetId, result: j.result, error: j.error, createdAt: j.createdAt }
  }

  startJob({ projectId, type, label, targetId }, runner) {
    const job = {
      id: uid('job'), projectId, type, label, targetId: targetId || '',
      status: 'queued', progress: 0, stage: '排队中', result: null, error: '',
      createdAt: nowIso(), updatedAt: nowIso(),
    }
    this.store.putJob(job)
    const controller = new AbortController()
    this.activeJobs.set(job.id, controller)
    const run = (async () => {
      // Yield one tick so HTTP callers receive queued state immediately.
      await new Promise(r => setTimeout(r, 20))
      if (controller.signal.aborted) throw Object.assign(new Error('任务已取消'), { name: 'AbortError' })
      job.status = 'running'
      job.stage = '开始执行'
      this.store.putJob(job)
      try {
        const result = await runner({
          signal: controller.signal,
          jobId: job.id,
          report: (progress, stage) => {
            job.progress = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)))
            if (stage) job.stage = String(stage)
            this.store.putJob(job)
          },
        })
        if (job.status === 'cancelled') return job
        job.status = 'done'
        job.progress = 100
        job.result = result ?? { ok: true }
        job.stage = '完成'
      } catch (err) {
        if (controller.signal.aborted || err?.name === 'AbortError') {
          if (job.status !== 'paused') {
            job.status = 'cancelled'
            job.stage = '已取消'
          }
        } else if (err?.code === 'SCRIPT_CONFIRMATION_REQUIRED') {
          job.status = 'paused'
          job.stage = '剧本未确认，已暂停'
          job.error = err.message
        } else {
          job.status = 'error'
          job.error = err?.message || String(err)
          job.stage = '失败'
        }
      } finally {
        this.activeJobs.delete(job.id)
        this.store.putJob(job)
      }
      return job
    })()
    this.activeJobs.set(`${job.id}_promise`, run)
    return this._jobSummary(job)
  }

  async waitForJob(jobId, timeoutMs = 1200000, signal) {
    const existing = this.activeJobs.get(`${jobId}_promise`)
    if (existing) return this._jobSummary(await existing)
    const j = this.store.state.jobs[jobId]
    if (!j) throw new CreatorError(`任务不存在: ${jobId}`)
    return this._jobSummary(j)
  }

  async cancelJob({ jobId, markPaused = false }) {
    const j = this.store.state.jobs[jobId]
    if (!j) throw new CreatorError(`任务不存在: ${jobId}`)
    const ctrl = this.activeJobs.get(jobId)
    if (ctrl) ctrl.abort()
    if (j.status === 'queued' || j.status === 'running') {
      j.status = markPaused ? 'paused' : 'cancelled'
      j.stage = markPaused ? '已暂停（可重试）' : '已取消'
      this.store.putJob(j)
    }
    return { job: this._jobSummary(j) }
  }

  listJobs({ projectId }) {
    return { jobs: this.store.projectJobs(projectId).map(j => this._jobSummary(j)) }
  }

  _requireImageProfile(modelBindings = {}) {
    const prof = findProfile(this.settings, 'image', modelBindings.imageProfileId)
    if (!prof) throw new CreatorError('未配置图片生成模型：请点击「模型配置」添加 Image 模型（如 DashScope wanx/qwen-image、OpenAI 兼容 gpt-image 等）。', 'IMAGE_MODEL_NOT_CONFIGURED')
    return prof
  }

  _requireVideoProfile(modelBindings = {}) {
    const prof = findProfile(this.settings, 'video', modelBindings.videoProfileId)
    if (!prof) throw new CreatorError('未配置视频生成模型：请点击「模型配置」添加 Video 模型（如 DashScope wan3/wan2.7、火山 Seedance、可灵、MiniMax 等）。', 'VIDEO_MODEL_NOT_CONFIGURED')
    return prof
  }

  orderedShotReferenceAssets(p, shot) {
    // Canonical order contract: storyboard -> lineup -> character -> scene -> prop.
    const buckets = { storyboard: [], lineup: [], character: [], scene: [], prop: [] }
    const push = (bucket, assetId) => {
      if (!assetId || !this.store.state.assets[assetId]) return
      if (!buckets[bucket].some(a => a.id === assetId)) buckets[bucket].push(this.store.state.assets[assetId])
    }
    if (shot.refImageMode !== 'anchor-first') push('storyboard', shot.imageAssetId)
    for (const id of shot.refAssetIds || []) {
      const a = this.store.state.assets[id]
      if (!a) continue
      push(a.role === 'character_anchor' ? 'character' : a.role === 'scene_anchor' ? 'scene' : a.role === 'lineup' ? 'lineup' : a.role === 'prop' ? 'prop' : 'storyboard', id)
    }
    for (const cid of shot.characterIds || []) {
      const c = p.script.characters.find(x => x.id === cid)
      push('character', c?.anchorAssetId)
    }
    const scene = p.script.scenes.find(s => s.id === shot.sceneId)
    push('scene', scene?.anchorAssetId)
    const out = [...buckets.storyboard, ...buckets.lineup, ...buckets.character, ...buckets.scene, ...buckets.prop]
    return out
  }

  _makeConfirmationCard({ projectId, kind, items, operation, params }) {
    const totalCny = Math.round(items.reduce((s, it) => s + (it.estimatedCost?.totalCny || 0), 0) * 10000) / 10000
    const card = {
      id: uid('pc'),
      projectId,
      kind,
      title: operation.label || (kind === 'video' ? '视频生产确认' : kind === 'anchors' ? '一致性资产生产确认' : '图片生产确认'),
      operation: operation.type,
      params: clone(params || {}),
      items,
      totalCny,
      currency: this.settings.currency || 'CNY',
      status: 'pending',
      createdAt: nowIso(),
    }
    this.store.putConfirmation(card)
    return card
  }

  async decideConfirmation({ confirmationId, decision = 'approve' }) {
    const card = this.store.state.confirmations[confirmationId]
    if (!card) throw new CreatorError(`生产确认单不存在: ${confirmationId}`)
    if (card.status !== 'pending') return { confirmation: card, alreadyResolved: true }
    card.status = decision === 'approve' ? 'approved' : 'cancelled'
    this.store.putConfirmation(card)
    if (card.status === 'cancelled') return { confirmation: clone(card) }

    // Execute approved operation without re-requesting confirmation.
    const { operation, params, projectId } = card
    let result
    if (operation === 'shot_image') {
      result = await this.generateShotImage({ ...params, projectId, skipConfirmation: true })
    } else if (operation === 'shot_video') {
      result = await this.generateShotVideo({ ...params, projectId, skipConfirmation: true })
    } else if (operation === 'batch_shot_images') {
      result = await this.generateBatchShotImages({ ...params, projectId, skipConfirmation: true })
    } else if (operation === 'batch_shot_videos') {
      result = await this.generateBatchShotVideos({ ...params, projectId, skipConfirmation: true })
    } else if (operation === 'anchors') {
      result = await this.generateAnchorAssets({ ...params, projectId, skipConfirmation: true })
    } else if (operation === 'tts') {
      result = await this.generateNarration({ ...params, projectId })
    }
    return { confirmation: clone(card), result }
  }

  async generateAnchorAssets({ projectId, target, skipConfirmation = false, by = 'user' }, exec = {}) {
    const p = this.store.getProject(projectId)
    this.assertCanProduceMedia(p)
    const prof = this._requireImageProfile(p.modelBindings)
    const characters = target?.characterId ? p.script.characters.filter(c => c.id === target.characterId) : p.script.characters.filter(c => !c.anchorAssetId || target?.force)
    const scenes = target?.sceneId ? p.script.scenes.filter(s => s.id === target.sceneId) : p.script.characters.length >= 0 ? p.script.scenes.filter(s => !s.anchorAssetId || target?.force) : []
    const wantedC = target?.onlyScenes ? [] : characters
    const wantedS = target?.onlyCharacters ? [] : scenes
    const totalCount = wantedC.length + wantedS.length
    if (!totalCount) return { ok: true, message: '所有角色与场景锚点均已生成', generated: 0 }

    if (this.settings.requireProductionConfirmation && !skipConfirmation) {
      const card = this._makeConfirmationCard({
        projectId, kind: 'anchors',
        operation: { type: 'anchors' },
        params: { target },
        items: [
          ...wantedC.map(c => ({ label: `角色锚点：${c.name}`, model: prof.model, params: { prompt: c.anchorPrompt }, estimatedCost: estimateImageCost(this.settings, 1, prof.model) })),
          ...wantedS.map(s => ({ label: `场景基准：${s.name}`, model: prof.model, params: { prompt: s.anchorPrompt }, estimatedCost: estimateImageCost(this.settings, 1, prof.model) })),
        ],
      })
      return { confirmationRequired: true, confirmation: clone(card), message: '已生成付费生产确认卡，点击「继续」后提交计费任务。' }
    }

    const job = this.startJob({ projectId, type: 'anchors', label: `生成角色/场景一致性锚点 (${totalCount} 张)` }, async ({ signal, report }) => {
      let done = 0
      for (const c of wantedC) {
        const r = await this._executeAnchorImage(p, 'character', c, prof, by)
        done += 1
        report((done / totalCount) * 100, `角色锚点 ${c.name} (${done}/${totalCount})`)
        void r
      }
      for (const s of wantedS) {
        await this._executeAnchorImage(p, 'scene', s, prof, by)
        done += 1
        report((done / totalCount) * 100, `场景基准 ${s.name} (${done}/${totalCount})`)
      }
      return { generated: totalCount }
    })
    return { ok: true, started: true, job }
  }

  async _executeAnchorImage(p, type, entity, prof, by) {
    const fp = await generateImage(prof, this.settings, {
      prompt: entity.anchorPrompt,
      ratio: type === 'character' ? '1:1' : p.ratio,
      resolution: p.resolution,
    }, { outDir: path.join(this.projectDir(p.id), 'media') })
    const assetId = uid('asset')
    const dest = path.join(this.projectDir(p.id), 'media', path.basename(fp))
    if (fp !== dest) fs.renameSync(fp, dest)
    const role = type === 'character' ? 'character_anchor' : 'scene_anchor'
    const prevId = entity.anchorAssetId || ''
    await this._registerAssetFile({ projectId: p.id, assetId, filePath: dest, name: `${type === 'character' ? '角色' : '场景'}·${entity.name}`, kind: 'image', origin: 'generated' })
    const a = this.store.getAsset(assetId)
    a.role = role
    a.prompt = entity.anchorPrompt
    a.model = prof.model
    this.store.putAsset(a)
    entity.anchorAssetId = assetId
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    if (by === 'agent') this._pushMediaReview(p.id, role, entity.id, `锚点图·${entity.name}`, assetId, prevId, { [type === 'character' ? 'char' : 'scene']: entity.id }, role)
    return { assetId, entity: entity.name }
  }

  _pushMediaReview(projectId, targetType, targetId, title, newAssetId, prevAssetId, extra = {}, locatorTab) {
    return this.store.putReview({
      id: uid('rev'), projectId, kind: 'media', targetType, targetId,
      title,
      summary: 'AI 生成的媒体结果，可预览后保留或撤销',
      assetId: newAssetId,
      beforeAssetId: prevAssetId || '',
      afterAssetId: newAssetId,
      status: 'pending',
      locator: { tab: locatorTab || (targetType === 'shot' ? 'storyboard' : 'assets'), targetId },
      undoPatch: { type: 'restoreMediaRef', targetType, targetId, prevAssetId: prevAssetId || '', newAssetId, ...extra },
      createdAt: nowIso(),
    })
  }

  async generateShotImage({ projectId, shotId, prompt, referenceAssetIds, modelOverride, skipConfirmation = false, by = 'user' }) {
    const p = this.store.getProject(projectId)
    this.assertCanProduceMedia(p)
    const shot = p.storyboard.find(s => s.id === shotId)
    if (!shot) throw new CreatorError(`镜头不存在: ${shotId}`, 'SHOT_NOT_FOUND')
    const prof = this._requireImageProfile(p.modelBindings)
    if (modelOverride) prof.model = modelOverride
    if (this.settings.requireProductionConfirmation && !skipConfirmation) {
      const card = this._makeConfirmationCard({
        projectId, kind: 'image', operation: { type: 'shot_image', label: `镜头 ${shot.index} 分镜图` },
        params: { shotId, prompt, referenceAssetIds, modelOverride, by },
        items: [{ label: `分镜图 ${shot.index} · ${shot.title}`, model: prof.model, params: { ratio: p.ratio, resolution: p.resolution, prompt: prompt || shot.imagePrompt }, estimatedCost: estimateImageCost(this.settings, 1, prof.model) }],
      })
      return { confirmationRequired: true, confirmation: clone(card), message: '已生成图片生产确认卡，点击「继续」后提交计费任务。' }
    }

    // Manual regeneration pauses downstream nodes.
    this._pauseDownstreamOfShot(p, shot)
    const job = this.startJob({ projectId, type: 'shot_image', label: `生成分镜图 #${shot.index} ${shot.title}`, targetId: shot.id }, async ({ signal, report }) => {
      shot.status = 'generating'
      this.store.putProject(p)
      try {
        let refs = (referenceAssetIds || shot.refAssetIds || []).map(id => this.store.state.assets[id]).filter(Boolean)
        if (!refs.length) {
          for (const cid of shot.characterIds || []) {
            const c = p.script.characters.find(x => x.id === cid)
            if (c?.anchorAssetId && this.store.state.assets[c.anchorAssetId]) refs.push(this.store.state.assets[c.anchorAssetId])
          }
          const sc = p.script.scenes.find(s => s.id === shot.sceneId)
          if (sc?.anchorAssetId && this.store.state.assets[sc.anchorAssetId]) refs.push(this.store.state.assets[sc.anchorAssetId])
        }
        const charsText = p.script.characters.filter(c => shot.characterIds?.includes(c.id)).map(c => `${c.name} (${c.appearance})`).join(', ')
        const fullPrompt = `${charsText ? charsText + ', ' : ''}${prompt || shot.imagePrompt}`
        report(10, '上传参考图并提交图片模型')
        const out = await generateImage(prof, this.settings, { prompt: fullPrompt, ratio: p.ratio, resolution: p.resolution, referencePaths: refs.map(r => r.filePath) }, { signal, outDir: path.join(this.projectDir(p.id), 'media'), onProgress: report })
        const assetId = uid('asset')
        const dest = path.join(this.projectDir(p.id), 'media', path.basename(out))
        if (out !== dest) fs.renameSync(out, dest)
        const prevId = shot.imageAssetId || ''
        const r = await this._registerAssetFile({ projectId: p.id, assetId, filePath: dest, name: `分镜图 #${shot.index} ${shot.title}`, kind: 'image', origin: 'generated' })
        const asset = this.store.getAsset(assetId)
        asset.role = 'storyboard'
        asset.prompt = fullPrompt
        asset.model = prof.model
        this.store.putAsset(asset)
        shot.imageAssetId = assetId
        shot.status = shot.videoAssetId ? 'video_ready' : 'image_ready'
        // Add storyboard image as primary R2V reference if not already first.
        this.rebuildWorkGraph(p)
        this.store.putProject(p)
        const review = this._pushMediaReview(p.id, 'shot', shot.id, `分镜图 #${shot.index} ${shot.title}`, assetId, prevId, {}, 'storyboard')
        return { ok: true, assetId, url: this.store.mediaUrlFor(dest), reviewId: review.id, asset: r.asset }
      } catch (err) {
        if (!signal.aborted) { shot.status = shot.videoAssetId ? 'video_ready' : 'draft'; this.store.putProject(p) }
        throw err
      }
    })
    return { ok: true, started: true, job }
  }

  async generateBatchShotImages({ projectId, shotIds, skipConfirmation = false, by = 'user' }) {
    const p = this.store.getProject(projectId)
    this.assertCanProduceMedia(p)
    const prof = this._requireImageProfile(p.modelBindings)
    const shots = shotIds?.length ? p.storyboard.filter(s => shotIds.includes(s.id)) : p.storyboard.filter(s => !s.imageAssetId)
    if (!shots.length) return { ok: true, message: '所选分镜均已有分镜图', started: false }
    if (this.settings.requireProductionConfirmation && !skipConfirmation) {
      const card = this._makeConfirmationCard({
        projectId, kind: 'image', operation: { type: 'batch_shot_images', label: `批量分镜图 (${shots.length} 张)` },
        params: { shotIds: shots.map(s => s.id), by },
        items: shots.map(s => ({ label: `#${s.index} ${s.title}`, model: prof.model, params: { durationSec: s.durationSec }, estimatedCost: estimateImageCost(this.settings, 1, prof.model) })),
      })
      return { confirmationRequired: true, confirmation: clone(card) }
    }
    const job = this.startJob({ projectId, type: 'batch_shot_images', label: `批量生成分镜图 (${shots.length} 张)` }, async ({ report }) => {
      const ids = []
      let i = 0
      for (const s of shots) {
        const r = await this.generateShotImage({ projectId, shotId: s.id, skipConfirmation: true, by })
        if (r.job) {
          await this.waitForJob(r.job.id, 900000)
          // Collect produced image from updated shot
        }
        const refreshed = this.store.getProject(projectId).storyboard.find(x => x.id === s.id)
        if (refreshed?.imageAssetId) ids.push(refreshed.imageAssetId)
        i += 1
        report((i / shots.length) * 100, `分镜图 ${i}/${shots.length}`)
      }
      return { generated: ids.length, assetIds: ids }
    })
    return { ok: true, started: true, job }
  }

  async generateShotVideo({ projectId, shotId, mode, prompt, durationSec, resolution, ratio, skipConfirmation = false, by = 'user', explicitContinue = false }) {
    const p = this.store.getProject(projectId)
    this.assertCanProduceMedia(p)
    const shot = p.storyboard.find(s => s.id === shotId)
    if (!shot) throw new CreatorError(`镜头不存在: ${shotId}`, 'SHOT_NOT_FOUND')
    const prof = this._requireVideoProfile(p.modelBindings)

    // Determine mode: explicit > storyboard image (i2v) > anchors (r2v) > t2v.
    let effectiveMode = mode
    const r2vRefs = this.orderedShotReferenceAssets(p, shot)
    if (!effectiveMode || effectiveMode === 'auto') {
      const cap = findVideoCapability(prof.model, prof.protocol)
      if (r2vRefs.length && cap.modes.includes('r2v')) effectiveMode = 'r2v'
      else if (shot.imageAssetId && cap.modes.includes('i2v')) effectiveMode = 'i2v'
      else effectiveMode = cap.modes.includes('t2v') ? 't2v' : cap.modes[0]
    }
    let refAssets = effectiveMode === 'i2v'
      ? (shot.imageAssetId && this.store.state.assets[shot.imageAssetId] ? [this.store.state.assets[shot.imageAssetId]] : r2vRefs.slice(0, 1))
      : r2vRefs
    if ((effectiveMode === 'i2v' || effectiveMode === 'r2v') && !refAssets.length && explicitContinue) effectiveMode = 't2v'
    const dur = Number(durationSec || shot.durationSec || 5)
    const res = resolution || p.resolution || '720p'
    const ratioVal = ratio || p.ratio || '16:9'
    const check = validateVideoRequest({ model: prof.model, protocol: prof.protocol, mode: effectiveMode, durationSec: dur, resolution: res, ratio: ratioVal, refCount: refAssets.length })
    if (!check.ok) throw new CreatorError(check.error, check.code)

    if (this.settings.requireProductionConfirmation && !skipConfirmation) {
      const card = this._makeConfirmationCard({
        projectId, kind: 'video', operation: { type: 'shot_video', label: `镜头 ${shot.index} 视频` },
        params: { shotId, mode: effectiveMode, prompt, durationSec: dur, resolution: res, ratio: ratioVal, by },
        items: [{
          label: `镜头 #${shot.index} ${shot.title} (${effectiveMode.toUpperCase()}, ${dur}s)`,
          model: prof.model,
          params: { mode: effectiveMode, durationSec: dur, resolution: res, ratio: ratioVal, references: refAssets.map(r => r.name), referenceOrder: R2V_REFERENCE_ORDER },
          estimatedCost: estimateVideoCost(this.settings, dur, prof.model),
        }],
      })
      return { confirmationRequired: true, confirmation: clone(card), mode: effectiveMode }
    }

    if (shot.videoAssetId && !explicitContinue) this._pauseDownstreamOfShot(p, shot)
    else if (explicitContinue) this._clearDownstreamHoldFrom(p, shot)

    const job = this.startJob({ projectId, type: 'shot_video', label: `生成视频 #${shot.index} (${effectiveMode.toUpperCase()})`, targetId: shot.id }, async ({ signal, report }) => {
      shot.status = 'queued'
      this.store.putProject(p)
      try {
        // Re-read latest shot prompt & duration at submission time (paused requests resume with fresh inputs).
        const latest = this.store.getProject(projectId).storyboard.find(s => s.id === shotId) || shot
        const finalPrompt = prompt || latest.videoPrompt || latest.description || latest.imagePrompt
        // Refresh current refs in case anchors were updated.
        const liveR2v = this.orderedShotReferenceAssets(this.store.getProject(projectId), latest)
        let liveRefs = effectiveMode === 'i2v'
          ? (latest.imageAssetId && this.store.state.assets[latest.imageAssetId] ? [this.store.state.assets[latest.imageAssetId]] : liveR2v.slice(0, 1))
          : (effectiveMode === 't2v' ? [] : liveR2v)
        shot.status = 'generating'
        this.store.putProject(p)
        const out = await generateVideo(prof, this.settings, {
          prompt: finalPrompt,
          mode: effectiveMode,
          durationSec: latest.durationSec || dur,
          resolution: res,
          ratio: ratioVal,
          referencePaths: liveRefs.map(r => r.filePath),
        }, { signal, outDir: path.join(this.projectDir(p.id), 'media'), onProgress: report })

        const assetId = uid('asset')
        const dest = path.join(this.projectDir(p.id), 'media', path.basename(out))
        if (out !== dest) fs.renameSync(out, dest)
        const prevId = latest.videoAssetId || ''
        await this._registerAssetFile({ projectId: p.id, assetId, filePath: dest, name: `镜头视频 #${latest.index} ${latest.title}`, kind: 'video', origin: 'generated' })
        const asset = this.store.getAsset(assetId)
        asset.role = 'shot_video'
        asset.prompt = finalPrompt
        asset.model = prof.model
        this.store.putAsset(asset)
        latest.videoAssetId = assetId
        latest.status = 'video_ready'
        // Sync or append timeline clip for this shot (keep sequence in storyboard order).
        this._syncShotIntoTimeline(p, latest)
        this.rebuildWorkGraph(p)
        this.store.putProject(p)
        const review = this._pushMediaReview(p.id, 'shot', latest.id, `镜头视频 #${latest.index} ${latest.title}`, assetId, prevId, { syncTimeline: true }, 'storyboard')
        return { ok: true, assetId, url: this.store.mediaUrlFor(dest), durationSec: latest.durationSec, mode: effectiveMode, reviewId: review.id }
      } catch (err) {
        if (!signal.aborted) {
          const paused = err?.message?.includes('剧本')
          latest.status = paused ? 'paused' : (latest.videoAssetId ? 'video_ready' : 'error')
          this.store.putProject(p)
        }
        throw err
      }
    })
    return { ok: true, started: true, mode: effectiveMode, job }
  }

  _syncShotIntoTimeline(p, shot) {
    const existing = p.timeline.clips.find(c => c.trackId === 'video' && c.shotId === shot.id)
    if (existing) {
      existing.assetId = shot.videoAssetId
      existing.label = `#${shot.index} ${shot.title}`
    } else {
      p.timeline.clips.push({
        id: uid('clip'), trackId: 'video', assetId: shot.videoAssetId, shotId: shot.id,
        label: `#${shot.index} ${shot.title}`, start: 0, duration: Number(shot.durationSec) || 5, sourceStart: 0, volume: 1,
      })
    }
    p.timeline.clips = p.timeline.clips.sort((a, b) => {
      if (a.shotId && b.shotId) return (p.storyboard.findIndex(s => s.id === a.shotId) - p.storyboard.findIndex(s => s.id === b.shotId))
      if (a.shotId) return -1
      if (b.shotId) return 1
      return 0
    })
    reflowTimeline(p.timeline)
    // Sync subtitles from shot subtitles if not already present for this clip.
    p.timeline.subtitles = p.timeline.subtitles.filter(s => !(s.shotId === shot.id))
    for (const clip of p.timeline.clips) {
      if (clip.shotId !== shot.id) continue
      const subText = shot.subtitle || shot.dialogue || shot.narration
      if (subText) p.timeline.subtitles.push({ id: uid('sub'), clipId: clip.id, shotId: shot.id, start: clip.start + 0.1, end: clip.start + clip.duration - 0.1, text: subText })
    }
  }

  async generateBatchShotVideos({ projectId, shotIds, skipConfirmation = false, by = 'user' }) {
    const p = this.store.getProject(projectId)
    this.assertCanProduceMedia(p)
    const prof = this._requireVideoProfile(p.modelBindings)
    const shots = shotIds?.length ? p.storyboard.filter(s => shotIds.includes(s.id)) : p.storyboard.filter(s => !s.videoAssetId)
    if (!shots.length) return { ok: true, message: '所选分镜均已有视频片段', started: false }
    if (this.settings.requireProductionConfirmation && !skipConfirmation) {
      let totalCny = 0
      const items = shots.map((s) => {
        const est = estimateVideoCost(this.settings, Number(s.durationSec) || 5, prof.model)
        totalCny += est.totalCny
        return { label: `#${s.index} ${s.title} (${s.durationSec}s)`, model: prof.model, params: { durationSec: s.durationSec }, estimatedCost: est }
      })
      void totalCny
      const card = this._makeConfirmationCard({
        projectId, kind: 'video', operation: { type: 'batch_shot_videos', label: `批量生成镜头视频 (${shots.length} 镜)` },
        params: { shotIds: shots.map(s => s.id), by },
        items,
      })
      return { confirmationRequired: true, confirmation: clone(card) }
    }
    const job = this.startJob({ projectId, type: 'batch_shot_videos', label: `批量生成镜头视频 (${shots.length} 镜)` }, async ({ report }) => {
      let done = 0
      for (const s of shots) {
        const r = await this.generateShotVideo({ projectId, shotId: s.id, skipConfirmation: true, by })
        if (r.job) await this.waitForJob(r.job.id, 1800000)
        done += 1
        report((done / shots.length) * 100, `镜头视频 ${done}/${shots.length}`)
      }
      return { done }
    })
    return { ok: true, started: true, job }
  }

  async generateNarration({ projectId, shotId, text, voice, speed }) {
    const prof = findProfile(this.settings, 'tts')
    if (!prof) throw new CreatorError('未配置 TTS 语音合成模型：请在模型配置中添加 TTS（如 OpenAI 兼容 tts-1 或 DashScope qwen-tts）。', 'TTS_NOT_CONFIGURED')
    const p = this.store.getProject(projectId)
    const items = shotId ? p.storyboard.filter(s => s.id === shotId) : p.storyboard.filter(s => (s.narration || s.dialogue).trim() && !s.narrationAssetId)
    if (!items.length) return { ok: true, message: '没有需要配音的台词/旁白' }

    const job = this.startJob({ projectId, type: 'tts', label: `合成配音 (${items.length} 段)` }, async ({ signal, report }) => {
      let cursor = 0
      const added = []
      for (let i = 0; i < items.length; i++) {
        const s = items[i]
        const content = text && shotId ? text : (s.narration || s.dialogue)
        const out = await synthesizeTts(prof, this.settings, { text: content, voice: voice || prof.voice, speed }, { signal, outDir: path.join(this.projectDir(p.id), 'media') })
        const assetId = uid('asset')
        const dest = path.join(this.projectDir(p.id), 'media', path.basename(out))
        if (out !== dest) fs.renameSync(out, dest)
        await this._registerAssetFile({ projectId: p.id, assetId, filePath: dest, name: `配音 #${s.index} ${content.slice(0, 12)}`, kind: 'audio', origin: 'generated' })
        s.narrationAssetId = assetId
        const dur = Math.max(1, this.store.getAsset(assetId).durationSec || s.durationSec)
        p.timeline.audioTracks.push({ id: uid('aud'), assetId, kind: 'voice', start: timelineDuration(p.timeline) > cursor ? cursor : 0, volume: 1, durationSec: dur })
        cursor += Math.max(dur, s.durationSec || 5)
        added.push(assetId)
        report(((i + 1) / items.length) * 100, `配音 ${i + 1}/${items.length}`)
      }
      reflowTimeline(p.timeline)
      this.store.putProject(p)
      return { generated: added.length, assetIds: added }
    })
    return { ok: true, started: true, job }
  }

  // ---------------------------------------------------------------------------
  // Timeline editing & manual precision
  // ---------------------------------------------------------------------------

  getTimeline({ projectId }) {
    const p = this.store.getProject(projectId)
    return { timeline: clone(p.timeline), durationSec: timelineDuration(p.timeline), spec: resolutionFor(p.ratio, p.resolution) }
  }

  applyTimelineOps({ projectId, ops = [], by = 'user' }) {
    const p = this.store.getProject(projectId)
    // Whole-timeline restore powers client-side undo/redo of manual edits.
    const restore = (ops || []).find(o => (o.type || o.op) === 'restoreTimeline')
    if (restore) {
      const previous = clone(p.timeline)
      const next = clone(restore.timeline || {})
      next.clips = Array.isArray(next.clips) ? next.clips : []
      next.subtitles = Array.isArray(next.subtitles) ? next.subtitles : []
      next.overlays = Array.isArray(next.overlays) ? next.overlays : []
      next.audioTracks = Array.isArray(next.audioTracks) ? next.audioTracks : []
      next.subtitleStyle = { ...DEFAULT_SUBTITLE_STYLE, ...(next.subtitleStyle || {}) }
      p.timeline = next
      reflowTimeline(p.timeline)
      this.rebuildWorkGraph(p)
      this.store.putProject(p)
      return { ok: true, restored: true, timeline: clone(p.timeline), durationSec: timelineDuration(p.timeline), previous }
    }
    const tl = p.timeline
    const before = clone(tl)

    for (const op of ops || []) {
      const type = op.type || op.op
      switch (type) {
        case 'addClip': {
          const asset = op.assetId ? this.store.getAsset(op.assetId) : null
          const dur = Number(op.duration) || (asset?.durationSec ? Math.min(asset.durationSec, 15) : 5)
          const trackId = op.trackId || 'video'
          const clip = {
            id: uid('clip'), trackId, assetId: op.assetId || '', shotId: op.shotId || '',
            label: op.label || asset?.name || '片段', start: Number(op.start) || 0, duration: Math.max(0.5, dur),
            sourceStart: Number(op.sourceStart) || 0, volume: op.volume ?? 1, muted: Boolean(op.muted),
            transitionIn: Boolean(op.transitionIn), transitionOut: Boolean(op.transitionOut), transitionDuration: op.transitionDuration ?? 0.4,
            motion: op.motion || 'none', opacity: op.opacity ?? 1,
          }
          tl.clips.push(clip)
          if (trackId === 'video' && op.index !== undefined) {
            const videos = tl.clips.filter(c => c.trackId === 'video')
            const others = tl.clips.filter(c => c.trackId !== 'video')
            videos.splice(Math.max(0, Math.min(videos.length - 1, op.index)), videos.length - 1)
            const idx = Math.max(0, Math.min(op.index, videos.length))
            // Move specific clip to index position among videos.
            const othersVid = videos.filter(c => c.id !== clip.id)
            othersVid.splice(idx, 0, clip)
            tl.clips = [...othersVid, ...others]
          }
          break
        }
        case 'removeClip':
        case 'deleteClip':
          tl.clips = tl.clips.filter(c => c.id !== op.clipId)
          tl.subtitles = tl.subtitles.filter(s => s.clipId !== op.clipId)
          break
        case 'updateClip':
          for (const c of tl.clips) {
            if (c.id !== op.clipId) continue
            for (const k of ['duration', 'sourceStart', 'volume', 'label', 'transitionIn', 'transitionOut', 'transitionDuration', 'motion', 'opacity', 'muted', 'trackId']) {
              if (op[k] !== undefined) c[k] = op[k]
            }
            if (op.newTrackId) c.trackId = op.newTrackId
          }
          break
        case 'trimClip':
          for (const c of tl.clips) {
            if (c.id !== op.clipId) continue
            if (op.sourceStart !== undefined) c.sourceStart = Math.max(0, Number(op.sourceStart))
            if (op.duration !== undefined) c.duration = Math.max(0.5, Number(op.duration))
          }
          break
        case 'moveClip': {
          const target = tl.clips.find(c => c.id === op.clipId)
          if (target) {
            if (target.trackId !== 'video') {
              if (op.start !== undefined) target.start = Math.max(0, Number(op.start))
              break
            }
            const videos = tl.clips.filter(c => c.trackId === 'video')
            const others = tl.clips.filter(c => c.trackId !== 'video')
            const rest = videos.filter(c => c.id !== target.id)
            const idx = op.index !== undefined ? Math.max(0, Math.min(rest.length, Number(op.index))) : rest.length
            rest.splice(idx, 0, target)
            tl.clips = [...rest, ...others]
          }
          break
        }
        case 'splitClip': {
          const idx = tl.clips.findIndex(c => c.id === op.clipId)
          if (idx >= 0) {
            const c = tl.clips[idx]
            const at = Number(op.atOffset ?? (Number(op.atTime || c.duration / 2) - c.start))
            if (at > 0.3 && at < c.duration - 0.3) {
              const right = { ...c, id: uid('clip'), duration: c.duration - at, sourceStart: (c.sourceStart || 0) + at }
              c.duration = at
              tl.clips.splice(idx + 1, 0, right)
            }
          }
          break
        }
        case 'addSubtitle':
          tl.subtitles.push({ id: uid('sub'), clipId: op.clipId || '', start: Number(op.start) || 0, end: Math.max(Number(op.start) || 0, Number(op.end ?? (Number(op.start || 0) + 3))), text: String(op.text || '') })
          break
        case 'updateSubtitle':
          for (const s of tl.subtitles) {
            if (s.id !== op.subtitleId) continue
            if (op.text !== undefined) s.text = String(op.text)
            if (op.start !== undefined) s.start = Math.max(0, Number(op.start))
            if (op.end !== undefined) s.end = Math.max(s.start + 0.2, Number(op.end))
          }
          break
        case 'removeSubtitle':
        case 'deleteSubtitle':
          tl.subtitles = tl.subtitles.filter(s => s.id !== op.subtitleId)
          break
        case 'addOverlay':
          tl.overlays.push({
            id: uid('ov'), type: op.overlayType || 'text', text: op.text || '', assetId: op.assetId || '',
            start: Number(op.start) || 0, end: Math.max(Number(op.start || 0) + 1, Number(op.end || 5)),
            x: op.x, y: op.y, fontSize: op.fontSize || 30, color: op.color || 'white', motion: op.motion || 'fade-in', enabled: true,
          })
          break
        case 'updateOverlay':
          for (const o of tl.overlays) {
            if (o.id !== op.overlayId) continue
            for (const k of ['text', 'start', 'end', 'x', 'y', 'fontSize', 'color', 'motion', 'enabled']) if (op[k] !== undefined) o[k] = op[k]
          }
          break
        case 'removeOverlay':
        case 'deleteOverlay':
          tl.overlays = tl.overlays.filter(o => o.id !== op.overlayId)
          break
        case 'addAudio':
          tl.audioTracks.push({ id: uid('aud'), assetId: op.assetId, kind: op.kind || 'music', start: Number(op.start) || 0, volume: op.volume ?? 0.6 })
          break
        case 'updateAudio':
          for (const a of tl.audioTracks) {
            if (a.id !== op.audioId) continue
            if (op.start !== undefined) a.start = Math.max(0, Number(op.start))
            if (op.volume !== undefined) a.volume = Number(op.volume)
          }
          break
        case 'removeAudio':
          tl.audioTracks = tl.audioTracks.filter(a => a.id !== op.audioId)
          break
        case 'setSubtitleStyle':
          tl.subtitleStyle = { ...tl.subtitleStyle, ...(op.style || {}) }
          break
        case 'autoFromShots':
          this._autoTimelineFromShots(p, Boolean(op.overwrite))
          break
        default:
          throw new CreatorError(`未知时间线操作: ${type}`)
      }
    }
    reflowTimeline(tl)
    this.rebuildWorkGraph(p)
    this.store.putProject(p)

    let reviewId = null
    if (by === 'agent' && ops.length) {
      const rev = this.store.putReview({
        id: uid('rev'), projectId, kind: 'text', targetType: 'timeline', targetId: projectId,
        title: 'Agent 调整时间线', summary: `执行 ${ops.length} 项时间线修改（${[...new Set(ops.map(o => o.type || o.op))].join('、')}）`,
        beforeText: `片段 ${before.clips.length} 个，时长 ${timelineDuration(before).toFixed(1)}s`,
        afterText: `片段 ${tl.clips.length} 个，字幕 ${tl.subtitles.length} 条，时长 ${timelineDuration(tl).toFixed(1)}s`,
        status: 'pending', locator: { tab: 'timeline' },
        undoPatch: { type: 'restoreTimeline', timeline: before },
        createdAt: nowIso(),
      })
      reviewId = rev.id
    }
    return { ok: true, timeline: clone(tl), durationSec: timelineDuration(tl), reviewId }
  }

  _autoTimelineFromShots(p, overwrite = true) {
    const ready = p.storyboard.filter(s => s.videoAssetId)
    if (overwrite) {
      p.timeline.clips = p.timeline.clips.filter(c => !c.shotId)
      p.timeline.subtitles = p.timeline.subtitles.filter(s => !s.shotId)
    }
    for (const sh of ready) {
      if (!p.timeline.clips.some(c => c.shotId === sh.id)) this._syncShotIntoTimeline(p, sh)
      else {
        // Keep length aligned with shot duration only when clip hasn't been manually trimmed.
        const c = p.timeline.clips.find(x => x.shotId === sh.id)
        if (c && c.duration === (Number(sh.durationSec) || 5)) c.duration = Number(sh.durationSec) || 5
      }
    }
    reflowTimeline(p.timeline)
  }

  async _autoBuildTimeline({ projectId }) {
    const p = this.store.getProject(projectId)
    this._autoTimelineFromShots(p, true)
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    return { timeline: clone(p.timeline), durationSec: timelineDuration(p.timeline), clips: p.timeline.clips.length }
  }

  // ---------------------------------------------------------------------------
  // Work graph & continue production
  // ---------------------------------------------------------------------------

  rebuildWorkGraph(p) {
    const prev = new Map((p.workGraph || []).map(n => [n.key, n]))
    const scriptDone = Boolean(p.script.episodes.length || p.script.scriptText.trim() || p.storyboard.length)
    const allowed = canProduceMedia(p)
    const nodes = []
    const pushNode = (key, label, kind, status, extra = {}) => {
      const old = prev.get(key)
      nodes.push({ key, label, kind, status, progress: status === 'done' ? 100 : (old?.progress || 0), holdReason: '', ...old, ...extra, label, kind })
    }
    pushNode('script', '剧本与蓝图', 'script', scriptDone ? 'done' : 'ready')

    const allCharsAnchored = p.script.characters.every(c => c.anchorAssetId)
    const allScenesAnchored = p.script.scenes.every(s => s.anchorAssetId)
    const anchorStatus = !scriptDone ? 'pending' : (!allowed ? 'paused' : (allCharsAnchored && allScenesAnchored ? 'done' : 'ready'))
    pushNode('anchors', `一致性资产 (${p.script.characters.filter(c => c.anchorAssetId).length + p.script.scenes.filter(s => s.anchorAssetId).length}/${p.script.characters.length + p.script.scenes.length})`, 'anchors', anchorStatus)

    let holdChain = false
    for (const sh of p.storyboard) {
      const imgStatus = !allowed ? 'paused' : (sh.imageAssetId ? 'done' : 'ready')
      const manualHold = !allowed ? '' : (holdChain ? '手动重新生成已暂停后续节点（点击「继续制作」恢复）' : '')
      const vidStatus = !allowed ? 'paused' : (manualHold && !sh.videoAssetId ? 'paused' : (sh.videoAssetId ? 'done' : (sh.status === 'generating' || sh.status === 'queued' ? 'running' : 'ready')))
      pushNode(`image_${sh.id}`, `#${sh.index} 分镜图`, 'shot_image', sh.status === 'generating' && !sh.videoAssetId ? 'running' : imgStatus, { shotId: sh.id, progress: sh.imageAssetId ? 100 : 0, holdReason: !allowed ? '等待剧本确认' : '' })
      pushNode(`video_${sh.id}`, `#${sh.index} 镜头视频`, 'shot_video', manualHold ? 'paused' : vidStatus, { shotId: sh.id, progress: sh.videoAssetId ? 100 : 0, holdReason: !allowed ? '等待剧本确认' : manualHold })
      if (sh.manualHold) holdChain = true
    }
    const hasVideos = p.storyboard.some(s => s.videoAssetId) || p.timeline.clips.length > 0
    pushNode('timeline', '时间线编排', 'timeline', hasVideos ? 'ready' : 'pending', { holdReason: '' })
    pushNode('render', '合成成片', 'render', p.timeline.clips.length ? (this.store.projectRenders(p.id).length ? 'done' : 'ready') : 'pending')
    p.workGraph = nodes
  }

  _pausePendingMediaNodes(p, reason) {
    for (const n of p.workGraph || []) {
      if ((n.kind === 'shot_video' || n.kind === 'shot_image' || n.kind === 'anchors') && (n.status === 'ready' || n.status === 'running')) {
        n.status = 'paused'
        n.holdReason = reason
      }
    }
  }

  _syncVideoHoldNodes(p) {
    if (!canProduceMedia(p)) this._pausePendingMediaNodes(p, '返回剧本阶段')
  }

  _pauseDownstreamOfShot(p, shot) {
    const startIdx = p.storyboard.findIndex(s => s.id === shot.id)
    for (let i = startIdx + 1; i < p.storyboard.length; i++) {
      p.storyboard[i].manualHold = true
      const n = p.workGraph.find(x => x.key === `video_${p.storyboard[i].id}`)
      if (n) { n.status = 'paused'; n.holdReason = 'manual_regeneration'; n.manualHold = true }
    }
    for (const key of ['timeline', 'render']) {
      const n = p.workGraph.find(x => x.key === key)
      if (n) { n.status = 'paused'; n.holdReason = 'manual_regeneration'; n.manualHold = true }
    }
  }

  _clearDownstreamHoldFrom(p, shot) {
    const startIdx = p.storyboard.findIndex(s => s.id === shot.id)
    for (const n of p.workGraph || []) {
      if (!n.holdReason?.includes('manual_regeneration') && n.holdReason !== '手动重新生成已暂停后续节点') continue
      n.holdReason = ''
      n.manualHold = false
      if (n.kind === 'shot_video') {
        const sh = p.storyboard.find(s => s.id === n.shotId)
        n.status = sh?.videoAssetId ? 'done' : (canProduceMedia(p) ? 'ready' : 'paused')
      } else n.status = 'ready'
      void startIdx
    }
    for (const sh of p.storyboard) sh.manualHold = false
  }

  async continueProduction({ projectId, step } = {}) {
    const p = this.store.getProject(projectId)
    if (!canProduceMedia(p)) {
      return { ok: false, code: 'SCRIPT_CONFIRMATION_REQUIRED', paused: true, reason: '当前处于「先写剧本」阶段，请点击「确认剧本并允许制作」后继续。', project: clone(p) }
    }
    // Continue clears manual regeneration hold so current inputs drive the next node.
    this._clearDownstreamHoldFrom(p, p.storyboard[0] || { id: '' })

    if (step === 'anchors') return this.generateAnchorAssets({ projectId })
    if (step === 'storyboard') return this.generateStoryboard({ projectId, mode: p.storyboard.length ? 'append' : 'replace' })
    if (step === 'timeline') return this._autoBuildTimeline({ projectId })

    // Smart next step selection.
    if (!p.storyboard.length && (p.script.episodes.length || p.script.scriptText || p.goal)) {
      if (p.script.episodes.length || p.script.scriptText) {
        return this.generateStoryboard({ projectId, mode: 'replace', by: 'agent' })
      }
    }
    const missingAnchors = [...p.script.characters.filter(c => !c.anchorAssetId), ...p.script.scenes.filter(s => !s.anchorAssetId)]
    if (missingAnchors.length && findProfile(this.settings, 'image', p.modelBindings.imageProfileId)) {
      return this.generateAnchorAssets({ projectId })
    }
    const missingImages = p.storyboard.filter(s => !s.imageAssetId)
    if (missingImages.length && findProfile(this.settings, 'image', p.modelBindings.imageProfileId)) {
      return this.generateBatchShotImages({ projectId, shotIds: missingImages.map(s => s.id), by: 'agent' })
    }
    const missingVideos = p.storyboard.filter(s => !s.videoAssetId)
    if (missingVideos.length && findProfile(this.settings, 'video', p.modelBindings.videoProfileId)) {
      return this.generateBatchShotVideos({ projectId, shotIds: missingVideos.map(s => s.id), by: 'agent' })
    }
    if (p.timeline.clips.length) {
      return this.startRender({ projectId })
    }
    return { ok: true, message: '当前没有待继续的制作步骤。可先生成剧本、拆分分镜或导入素材。' }
  }

  // ---------------------------------------------------------------------------
  // Review tray & stage gates (user-only decisions)
  // ---------------------------------------------------------------------------

  listReviews({ projectId, status = '' }) {
    let list = this.store.projectReviews(projectId).map(r => {
      const out = { ...r }
      if (r.assetId && this.store.state.assets[r.assetId]) {
        const a = this.store.getAsset(r.assetId)
        out.asset = { id: a.id, kind: a.kind, name: a.name, url: this.store.mediaUrlFor(a.filePath) }
      }
      return out
    })
    if (status) list = list.filter(r => r.status === status)
    return { reviews: list }
  }

  async reviewDecision({ projectId, reviewIds, decision = 'keep', feedback = '' }) {
    const ids = Array.isArray(reviewIds) ? reviewIds : [reviewIds]
    const p = this.store.getProject(projectId)
    const results = []
    for (const id of ids) {
      const r = this.store.state.reviews[id]
      if (!r || r.projectId !== projectId) continue
      if (r.status !== 'pending') continue
      if (decision === 'undo') {
        this._applyUndoPatch(p, r.undoPatch)
        r.status = 'undone'
        if (feedback) r.feedback = String(feedback).slice(0, 2000)
      } else {
        r.status = 'kept'
        if (r.targetType === 'shot' && r.assetId) {
          const shot = p.storyboard.find(s => s.id === r.targetId)
          if (shot && r.undoPatch?.targetType === 'shot') {
            // Ensure shot points at kept asset and sync timeline.
            if (this.store.state.assets[r.assetId]?.kind === 'video') {
              shot.videoAssetId = r.assetId
              this._syncShotIntoTimeline(p, shot)
            }
          }
        }
      }
      this.store.putReview(r)
      results.push({ id, status: r.status })
    }
    this.rebuildWorkGraph(p)
    this.store.putProject(p)
    return { ok: true, results }
  }

  _applyUndoPatch(p, patch) {
    if (!patch) return
    switch (patch.type) {
      case 'restoreScript':
        p.script = clone(patch.script)
        p.scriptVersion += 1
        p.scriptConfirmed = Boolean(patch.scriptConfirmed)
        if (p.scriptConfirmed) p.confirmedScriptVersion = p.scriptVersion
        if (!p.scriptConfirmed) this._pausePendingMediaNodes(p, '剧本审阅撤销，媒体制作暂停')
        break
      case 'restoreStoryboard':
        p.storyboard = clone(patch.storyboard)
        break
      case 'restoreShot': {
        const i = p.storyboard.findIndex(s => s.id === patch.shot.id)
        if (i >= 0) p.storyboard[i] = clone(patch.shot)
        else p.storyboard.push(clone(patch.shot))
        break
      }
      case 'restoreTimeline':
        p.timeline = clone(patch.timeline)
        break
      case 'restoreMediaRef': {
        if (patch.targetType === 'shot') {
          const sh = p.storyboard.find(s => s.id === patch.targetId)
          if (sh) {
            const field = this.store.state.assets[patch.newAssetId]?.kind === 'video' ? 'videoAssetId' : 'imageAssetId'
            sh[field] = patch.prevAssetId || ''
            sh.status = sh.videoAssetId ? 'video_ready' : (sh.imageAssetId ? 'image_ready' : 'draft')
            if (field === 'videoAssetId' && !patch.prevAssetId) {
              p.timeline.clips = p.timeline.clips.filter(c => c.shotId !== sh.id)
              reflowTimeline(p.timeline)
            }
          }
        } else if (patch.targetType === 'character_anchor' || patch.targetType === 'scene_anchor') {
          const arr = patch.targetType === 'character_anchor' ? p.script.characters : p.script.scenes
          const ent = arr.find(x => x.id === patch.targetId)
          if (ent) ent.anchorAssetId = patch.prevAssetId || ''
        }
        if (patch.newAssetId && this.store.state.assets[patch.newAssetId]) {
          this.store.getAsset(patch.newAssetId).reviewStatus = 'rejected'
          this.store.putAsset(this.store.state.assets[patch.newAssetId])
        }
        break
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering & project export
  // ---------------------------------------------------------------------------

  startRender({ projectId }) {
    const p = this.store.getProject(projectId)
    if (this.pendingRenderLocks.has(projectId)) throw new CreatorError('当前项目已有正在进行的成片合成任务', 'RENDER_BUSY')
    const renderId = uid('rnd')
    const workDir = path.join(this.projectDir(projectId), 'renders', renderId)
    const outFile = path.join(workDir, `${sanitizeFilename(p.title)}.mp4`)
    const renderRec = {
      id: renderId, projectId, title: p.title, status: 'running', filePath: outFile,
      durationSec: 0, width: 0, height: 0, createdAt: nowIso(),
    }
    this.store.state.renders[renderId] = renderRec
    this.store.save()

    this.pendingRenderLocks.add(projectId)
    const job = this.startJob({ projectId, type: 'render', label: `合成成片「${p.title}」` }, async ({ signal, report }) => {
      try {
        const tl = clone(p.timeline)
        const r = await renderTimeline(p, tl, (assetId) => this.store.state.assets[assetId]?.filePath || null, {
          config: this.settings, workDir, outFile, signal, onProgress: report,
        })
        // Write sidecar SRT.
        const { buildSrt } = await import('./ffmpeg.js')
        const srtPath = path.join(workDir, `${sanitizeFilename(p.title)}.srt`)
        fs.writeFileSync(srtPath, buildSrt(tl.subtitles), 'utf8')
        Object.assign(renderRec, { status: 'done', durationSec: r.durationSec, width: r.width, height: r.height, srtPath })
        this.store.state.renders[renderId] = renderRec
        this.store.save()
        return { renderId, filePath: outFile, url: this.store.mediaUrlFor(outFile), srtUrl: this.store.mediaUrlFor(srtPath), durationSec: r.durationSec, width: r.width, height: r.height }
      } catch (err) {
        renderRec.status = signal.aborted ? 'cancelled' : 'error'
        renderRec.error = err.message
        this.store.save()
        throw err
      } finally {
        this.pendingRenderLocks.delete(projectId)
      }
    })
    return { ok: true, job, renderId }
  }

  listRenders({ projectId }) {
    return { renders: this.store.projectRenders(projectId).map(r => ({ ...r, url: this.store.mediaUrlFor(r.filePath), srtUrl: r.srtPath ? this.store.mediaUrlFor(r.srtPath) : '' })) }
  }

  async groundingSearch({ query }) {
    return { results: await webGrounding(this.settings, query) }
  }

  async agentChat(args, exec = {}) {
    const { runAgentChat } = await import('./agent.js')
    return runAgentChat(this, args, exec)
  }

  startAgentChat({ projectId, message, contextRefs = [] }) {
    const label = `Agent: ${String(message || '').slice(0, 24)}`
    const job = this.startJob({ projectId, type: 'agent_chat', label }, async ({ signal, report }) => {
      report(10, 'Agent 思考与调用创作工具中')
      return this.agentChat({ projectId, message, contextRefs }, { signal })
    })
    return { job }
  }

  async stopAgentChat({ projectId }) {
    const c = this.chatAborts.get(projectId)
    if (c) c.abort()
    return { stopped: Boolean(c) }
  }

  close() {
    for (const c of this.activeJobs.values()) {
      if (typeof c?.abort === 'function') c.abort()
    }
    return this.store.flush().catch(() => {})
  }
}



function sanitizeFilename(name) {
  return String(name || 'render').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 60) || 'render'
}

export function timelineDuration(tl) {
  let max = 0
  for (const c of tl.clips || []) {
    if (c.trackId === 'video') max = Math.max(max, (c.start || 0) + (c.duration || 0))
    else max = Math.max(max, (c.start || 0) + (c.duration || 0))
  }
  for (const o of tl.overlays || []) max = Math.max(max, o.end || 0)
  for (const s of tl.subtitles || []) max = Math.max(max, s.end || 0)
  return Math.round(max * 100) / 100
}

export function reflowTimeline(tl) {
  // Video track plays sequentially without overlaps; non-video tracks use explicit start offsets.
  let cursor = 0
  for (const c of (tl.clips || []).filter(c => c.trackId === 'video')) {
    c.duration = Math.max(0.5, Number(c.duration) || 1)
    c.start = Math.round(cursor * 1000) / 1000
    cursor += c.duration
  }
  for (const c of (tl.clips || []).filter(c => c.trackId !== 'video')) {
    c.start = Math.max(0, Number(c.start) || 0)
  }
  // Keep clip-bound subtitles anchored when clip moved/reflowed.
  for (const s of tl.subtitles || []) {
    if (s.clipId) {
      const c = tl.clips.find(x => x.id === s.clipId)
      if (c) {
        const span = Math.max(0.5, c.duration - 0.2)
        s.start = Math.round((c.start + 0.1) * 100) / 100
        s.end = Math.round((s.start + Math.min(span, Math.max(0.5, (s.end - s.start) || span))) * 100) / 100
        if (s.end > c.start + c.duration) s.end = c.start + c.duration
      }
    }
  }
}

export function formatScriptSummary(s) {
  return [
    `故事梗概：${s.logline || ''}`,
    `简介：${s.synopsis || ''}`,
    ...s.episodes.map(e => `\n【${e.title}】${e.summary}\n${e.scriptText}`),
  ].join('\n').slice(0, 12000)
}

export { API_ROOT, crypto }

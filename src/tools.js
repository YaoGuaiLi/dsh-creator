const S = (extra = {}) => ({ type: 'object', additionalProperties: true, ...extra })
const str = (description, extra = {}) => ({ type: 'string', description, ...extra })
const num = (description) => ({ type: 'number', description })
const bool = (description) => ({ type: 'boolean', description })
const arr = (description, items = { type: 'object' }) => ({ type: 'array', description, items })

function compactJson(value) {
  const text = JSON.stringify(value)
  if (text.length <= 24000) return text
  // Bound very large payloads (e.g. full storyboard with long prompts) while keeping summary fields.
  return JSON.stringify({ ...value, _truncated: true, note: '结果过长已截断，请通过 UI 或更具体的查询读取详情。', preview: text.slice(0, 18000) })
}

export function buildToolDefs(service) {
  const wrap = (name, description, parameters, fn, timeoutMs = 120000) => ({
    name,
    description,
    parameters: { type: 'object', properties: parameters.properties || parameters, ...(parameters.required ? { required: parameters.required } : {}), additionalProperties: false },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: compactJson(value) }],
    },
    timeoutMs,
    async execute(args = {}, exec = {}) {
      try {
        const out = await fn(args || {}, exec)
        if (out && typeof out === 'object' && !Array.isArray(out)) return JSON.parse(JSON.stringify(out))
        return { ok: true, value: out }
      } catch (err) {
        return { ok: false, code: err.code || 'CREATOR_ERROR', error: err?.message || String(err) }
      }
    },
  })

  return [
    wrap('creator_project', '管理 Creator 视频创作项目（短剧生成、素材剪辑、通用创作）。返回项目 id、规格与剧本确认阶段。', S({
      action: { type: 'string', enum: ['list', 'get', 'create', 'update', 'duplicate', 'delete', 'export', 'import'], description: '项目操作类型' },
      projectId: str('项目 ID（get/update/duplicate/delete/export 必填）'),
      title: str('项目标题（create/update 可选）'),
      goal: str('创作目标或素材剪辑目标描述（create 建议填写）'),
      kind: { type: 'string', enum: ['short_drama', 'edit', 'general'], description: '创作类型：short_drama 短剧、edit 素材剪辑、general 通用生成' },
      ratio: { type: 'string', enum: ['16:9', '9:16', '1:1', '4:3', '3:4'], description: '画幅比例' },
      resolution: { type: 'string', enum: ['480p', '720p', '1080p'], description: '目标分辨率档位' },
      style: str('视觉风格描述'),
      templateId: str('内置模板 id（如 short-drama-cinematic、cat-launch、product-showcase、vlog-highlight、edu-math-tutorial）'),
      requireScriptConfirmation: bool('是否启用「先写剧本，确认后再生成图片/视频」。新短剧默认 true，edit 默认 false。'),
      patch: S({ description: 'update 时的字段补丁' }),
      manifest: S({ description: 'import 时的项目导出 JSON' }),
    }), async (a) => {
      switch (a.action) {
        case 'list': return { ok: true, ...service.listProjects({}) }
        case 'get': return { ok: true, ...service.getProjectSnapshot({ projectId: a.projectId }), assets: undefined, chat: undefined }
        case 'create': {
          const r = await service.createProject(a)
          return { ok: true, projectId: r.project.id, project: service.projectSummary(r.project), note: '项目已创建。短剧默认先写剧本，需用户在 Creator 工作台点击「确认剧本并允许制作」后才开放媒体生成。' }
        }
        case 'update': return service.updateProject({ projectId: a.projectId, patch: a.patch || { title: a.title, goal: a.goal, ratio: a.ratio, resolution: a.resolution, style: a.style, requireScriptConfirmation: a.requireScriptConfirmation } })
        case 'duplicate': return service.duplicateProject({ projectId: a.projectId })
        case 'delete': return service.deleteProject({ projectId: a.projectId })
        case 'export': { const r = await service.exportProject({ projectId: a.projectId }); return { ok: true, filePath: r.filePath, url: r.url } }
        case 'import': { const r = await service.importProject({ manifest: a.manifest }); return { ok: true, projectId: r.project.id } }
        default: throw new Error(`不支持的 action: ${a.action}`)
      }
    }),

    wrap('creator_script', '编写、修改或读取项目剧本与角色/场景设定。修改剧本稿会递增剧本版本并暂停媒体制作，直到用户重新确认。确认剧本必须由用户在界面点击「确认剧本并允许制作」。', S({
      action: { type: 'string', enum: ['get', 'generate', 'update', 'return_to_script'], description: '剧本操作' },
      projectId: str('项目 ID'),
      prompt: str('generate 时的额外编剧要求（题材、冲突、风格、结局走向）'),
      episodeCount: num('generate 时的分集数量'),
      durationTargetSec: num('目标总时长（秒）'),
      patch: S({ description: 'update 时修改的剧本字段：logline(梗概)、synopsis(简介)、scriptText(总剧本稿)、episodes[{id,title,summary,scriptText}]、characters、scenes。仅角色立绘/场景说明修改不触发暂停，修改梗概/简介/分集标题/剧本稿会暂停。' }),
    }), async (a, exec) => {
      if (a.action === 'get') {
        const p = service.store.getProject(a.projectId)
        return { ok: true, script: p.script, scriptVersion: p.scriptVersion, scriptConfirmed: service.projectSummary(p).scriptConfirmed }
      }
      if (a.action === 'generate') return service.generateScript({ projectId: a.projectId, prompt: a.prompt, episodeCount: a.episodeCount, durationTargetSec: a.durationTargetSec, by: 'agent' }, exec)
      if (a.action === 'update') return service.updateScript({ projectId: a.projectId, patch: a.patch || {}, by: 'agent' })
      if (a.action === 'return_to_script') return service.returnToScript({ projectId: a.projectId })
      throw new Error(`不支持的 action: ${a.action}`)
    }, 240000),

    wrap('creator_storyboard', '拆分剧本为分镜表或调整镜头参数（景别、运镜、时长、画面/视频提示词、台词字幕）。调整分镜拆分与镜头说明不会破坏剧本确认状态。', S({
      action: { type: 'string', enum: ['list', 'generate', 'update_shot', 'delete_shot', 'sync_prompts'], description: '分镜操作' },
      projectId: str('项目 ID'),
      shotId: str('镜头 ID（update_shot / delete_shot 必填）'),
      episodeId: str('只拆分某一集时使用'),
      mode: { type: 'string', enum: ['replace', 'append', 'merge'], description: 'generate 时替换还是追加' },
      shotCount: num('期望分镜数量'),
      patch: S({ description: 'update_shot 的字段：title, description, shotType, cameraMovement, durationSec, imagePrompt, videoPrompt, subtitle, dialogue, narration' }),
    }), async (a, exec) => {
      if (a.action === 'list') {
        const p = service.store.getProject(a.projectId)
        return { ok: true, storyboard: p.storyboard.map(s => ({ ...s, refAssetIds: s.refAssetIds })) }
      }
      if (a.action === 'generate') return service.generateStoryboard({ projectId: a.projectId, episodeId: a.episodeId, mode: a.mode || 'replace', shotCount: a.shotCount, by: 'agent' }, exec)
      if (a.action === 'update_shot') return service.updateShot({ projectId: a.projectId, shotId: a.shotId, patch: a.patch || {}, by: 'agent' })
      if (a.action === 'delete_shot') return service.deleteShot({ projectId: a.projectId, shotId: a.shotId })
      if (a.action === 'sync_prompts') return service.batchShotPrompts({ projectId: a.projectId })
      throw new Error(`不支持的 action: ${a.action}`)
    }, 240000),

    wrap('creator_asset', '导入与管理项目素材（本地路径、文件夹、URL）、提取关键帧做 VLM 画面理解与 ASR 人声转写，以及检索素材。', S({
      action: { type: 'string', enum: ['list', 'import_path', 'import_folder', 'import_url', 'analyze', 'analyze_all', 'delete'], description: '资产操作' },
      projectId: str('项目 ID'),
      assetId: str('资产 ID（analyze / delete 必填）'),
      filePath: str('本地文件绝对路径（import_path）'),
      folderPath: str('本地文件夹绝对路径（import_folder）'),
      url: str('公网 http/https 素材链接（import_url）'),
      name: str('自定义素材名称'),
      kind: str('按类型过滤：image / video / audio / file'),
      query: str('检索关键词（匹配名称、标签、AI 摘要与人声转写）'),
      analyzeNow: bool('导入后是否立即进行关键帧理解（默认 false）'),
    }), async (a, exec) => {
      switch (a.action) {
        case 'list': return { ok: true, ...service.listAssets({ projectId: a.projectId, kind: a.kind, query: a.query }) }
        case 'import_path': return service.importAssetFromPath({ projectId: a.projectId, filePath: a.filePath, name: a.name, analyze: a.analyzeNow })
        case 'import_folder': return service.importAssetFromFolder({ projectId: a.projectId, folderPath: a.folderPath })
        case 'import_url': return service.importAssetFromUrl({ projectId: a.projectId, url: a.url, name: a.name })
        case 'analyze': return service.analyzeAsset({ assetId: a.assetId }, exec)
        case 'analyze_all': return service.analyzeSources({ projectId: a.projectId }, exec)
        case 'delete': return service.deleteAsset({ projectId: a.projectId, assetId: a.assetId })
        default: throw new Error(`不支持的 action: ${a.action}`)
      }
    }, 300000),

    wrap('creator_generate', '生成一致性角色/场景锚点图、分镜图、参考/图生/文生视频（t2v/i2v/r2v）或 TTS 配音，或执行「继续制作」。付费生成前会先生成生产确认卡供用户点击「继续」，Agent 无法代替用户确认付费。', S({
      action: { type: 'string', enum: ['anchors', 'shot_image', 'batch_images', 'shot_video', 'batch_videos', 'narration', 'continue'], description: '生成类型' },
      projectId: str('项目 ID'),
      shotId: str('镜头 ID'),
      shotIds: arr('批量生成的镜头 ID 列表', { type: 'string' }),
      mode: { type: 'string', enum: ['auto', 't2v', 'i2v', 'r2v'], description: '视频生成模式。auto 自动按模型能力与参考图选择。R2V 参考图顺序固定为 storyboard → lineup → character → scene → prop。' },
      prompt: str('覆盖默认提示词（可选）'),
      durationSec: num('视频时长秒数（必须落在所选模型能力矩阵允许范围内）'),
      target: S({ description: 'anchors 时指定 {characterId?, sceneId?, force?}' }),
      wait: bool('是否等待当前生成完成后再返回（单张图默认 true，其余默认 false；付费确认卡仍立即返回）'),
    }), async (a, exec) => {
      let r
      if (a.action === 'anchors') r = await service.generateAnchorAssets({ projectId: a.projectId, target: a.target })
      else if (a.action === 'shot_image') r = await service.generateShotImage({ projectId: a.projectId, shotId: a.shotId, prompt: a.prompt, by: 'agent' })
      else if (a.action === 'batch_images') r = await service.generateBatchShotImages({ projectId: a.projectId, shotIds: a.shotIds, by: 'agent' })
      else if (a.action === 'shot_video') r = await service.generateShotVideo({ projectId: a.projectId, shotId: a.shotId, mode: a.mode === 'auto' ? undefined : a.mode, prompt: a.prompt, durationSec: a.durationSec, by: 'agent' })
      else if (a.action === 'batch_videos') r = await service.generateBatchShotVideos({ projectId: a.projectId, shotIds: a.shotIds, by: 'agent' })
      else if (a.action === 'narration') r = await service.generateNarration({ projectId: a.projectId, shotId: a.shotId, text: a.prompt })
      else if (a.action === 'continue') r = await service.continueProduction({ projectId: a.projectId })
      else throw new Error(`不支持的 action: ${a.action}`)

      const defaultWait = a.action === 'shot_image'
      const shouldWait = a.wait !== undefined ? a.wait : defaultWait
      if (r?.job && shouldWait) {
        const onAbort = () => { service.cancelJob({ jobId: r.job.id }).catch(() => {}) }
        exec.signal?.addEventListener('abort', onAbort, { once: true })
        try {
          const done = await service.waitForJob(r.job.id)
          return { ...done, message: done.status === 'done' ? '生成完成' : `生成未成功（${done.status}）`, done }
        } finally {
          exec.signal?.removeEventListener('abort', onAbort)
        }
      }
      if (r?.confirmationRequired) {
        return { ok: true, ...r, agentNote: '付费生产确认卡已展示给用户。请在回复中简要说明预估费用与模型参数，并请用户在工作台点击「继续」或「取消」。在收到确认前不要重复调用本工具。' }
      }
      return r
    }, 1800000),

    wrap('creator_timeline', '读取或精修项目多轨时间线（片段起止/顺序/分割/音量/转场，字幕增删改，文字动效叠层，配乐配音），或根据素材理解自动编排高光剪辑方案。', S({
      action: { type: 'string', enum: ['get', 'apply', 'auto_from_shots', 'rough_cut'], description: '时间线操作' },
      projectId: str('项目 ID'),
      ops: arr('apply 时的操作数组，元素如 {type:"addClip",assetId,duration,sourceStart}、{type:"trimClip",clipId,duration,sourceStart}、{type:"moveClip",clipId,index}、{type:"splitClip",clipId,atOffset}、{type:"addSubtitle",text,start,end}、{type:"updateSubtitle",subtitleId,text}、{type:"addOverlay",text,start,end} 等', { type: 'object' }),
      goal: str('rough_cut 时的剪辑目标描述'),
      targetDurationSec: num('rough_cut 目标成片时长秒数（默认 60）'),
      overwrite: bool('auto_from_shots 是否重置现有镜头片段'),
    }), async (a, exec) => {
      if (a.action === 'get') return { ok: true, ...service.getTimeline({ projectId: a.projectId }) }
      if (a.action === 'apply') return service.applyTimelineOps({ projectId: a.projectId, ops: a.ops || [], by: 'agent' })
      if (a.action === 'auto_from_shots') return service._autoBuildTimeline({ projectId: a.projectId })
      if (a.action === 'rough_cut') return service.planRoughCut({ projectId: a.projectId, goal: a.goal, targetDurationSec: a.targetDurationSec || 60, by: 'agent' }, exec)
      throw new Error(`不支持的 action: ${a.action}`)
    }, 240000),

    wrap('creator_review', '查看决策托盘中的待审阅项（Agent 生成的图片/视频与修改的文本）与待确认的生产确认卡。保留/撤销与付费确认必须由用户在界面操作，Agent 只可读取与说明。', S({
      projectId: str('项目 ID'),
      status: { type: 'string', enum: ['pending', 'kept', 'undone'], description: '按状态过滤，默认全部' },
    }), async (a) => {
      const reviews = service.listReviews({ projectId: a.projectId, status: a.status || 'pending' })
      const cards = service.store.projectConfirmations(a.projectId).filter(c => c.status === 'pending')
      return { ok: true, ...reviews, pendingConfirmations: cards.map(c => ({ id: c.id, title: c.title, totalCny: c.totalCny, items: c.items.length })), note: '请引导用户在 Creator 工作台的决策托盘点击「保留 / 撤销」或在生产确认卡点「继续 / 取消」。' }
    }),

    wrap('creator_render', '使用 ffmpeg 将当前项目时间线合成为成片 MP4（含简洁字幕、文字叠层与配音配乐混音），返回成片文件路径与访问 URL。', S({
      action: { type: 'string', enum: ['start', 'list'], description: 'start 启动合成，list 列出历史成片（默认 start）' },
      projectId: str('项目 ID'),
      wait: bool('是否等待合成完成（默认 true）'),
    }), async (a, exec) => {
      if (a.action === 'list') return { ok: true, ...service.listRenders({ projectId: a.projectId }) }
      const r = service.startRender({ projectId: a.projectId })
      if (a.wait === false) return { ok: true, started: true, ...r }
      const done = await service.waitForJob(r.job.id, 1800000, exec.signal)
      return { ok: done.status === 'done', status: done.status, error: done.error || undefined, ...(done.result || {}), message: done.status === 'done' ? '成片已合成完成' : '合成未完成' }
    }, 1800000),
  ]
}

export function registerTools(ctx, service) {
  const defs = buildToolDefs(service)
  if (!ctx.tools) return () => {}
  const disposers = []
  for (const def of defs) {
    disposers.push(ctx.tools.register(def))
  }
  return () => {
    for (const d of disposers.splice(0)) {
      try { d() } catch { /* ignore */ }
    }
  }
}

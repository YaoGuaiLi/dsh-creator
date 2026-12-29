import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

import { validateVideoRequest, resolutionFor, R2V_REFERENCE_ORDER } from '../src/constants.js'
import { buildSrt, buildAss, probeMedia, detectTools } from '../src/ffmpeg.js'
import { extractJson, applyContextBudget } from '../src/llm.js'
import { CreatorService, canProduceMedia } from '../src/service.js'
import { registerTools } from '../src/tools.js'
import { buildToolDefs } from '../src/tools.js'
import { runAgentChat } from '../src/agent.js'

function makeTempDir(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `dsh-creator-${label}-`))
}

function makeMockCtx(llmResponses = []) {
  const queue = [...llmResponses]
  const calls = []
  return {
    calls,
    pushLlm(...responses) { queue.push(...responses) },
    agentDefaultModel: {
      currentSelection: () => ({ provider: 'mock-provider', model: 'mock-llm' }),
    },
    llm: {
      listProviders: async () => [{ id: 'mock-provider', name: 'Mock Provider' }],
      listModels: async () => [{ id: 'mock-llm', name: 'Mock LLM' }],
      stream: (opts) => {
        calls.push(opts)
        const script = queue.shift()
        if (!script) throw new Error('No mock LLM response queued')
        return (async function* () {
          for (const ch of script) yield ch
        })()
      },
    },
  }
}

function textChunks(text) {
  return [{ type: 'text-delta', index: 0, text }, { type: 'finish', reason: { kind: 'stop' } }]
}

async function makeService(overrides = {}, llmResponses = []) {
  const dir = makeTempDir('data')
  const ctx = makeMockCtx(llmResponses)
  const service = new CreatorService(ctx, { dataDir: dir, ...overrides })
  service.saveSettings({ llmProvider: 'mock-provider', llmModel: 'mock-llm', ...overrides.settings })
  return { service, ctx, dir }
}

test('video capability matrix validates modes, durations, resolutions and reference limits', () => {
  assert.equal(R2V_REFERENCE_ORDER.join('->'), 'storyboard->lineup->character->scene->prop')
  assert.ok(validateVideoRequest({ model: 'wan3.0-video', protocol: 'dashscope', mode: 'r2v', durationSec: 5, refCount: 2 }).ok)
  assert.equal(validateVideoRequest({ model: 'wan2.7', protocol: 'dashscope', mode: 't2v', durationSec: 7, refCount: 0 }).code, 'VIDEO_DURATION_UNSUPPORTED')
  assert.equal(validateVideoRequest({ model: 'viduq3-mix', protocol: 'dashscope', mode: 't2v', durationSec: 5, refCount: 0 }).code, 'VIDEO_MODE_UNSUPPORTED')
  assert.equal(validateVideoRequest({ model: 'kling-2.6', protocol: 'dashscope', mode: 'r2v', durationSec: 5, refCount: 2 }).code, 'VIDEO_MODE_UNSUPPORTED')
  assert.equal(validateVideoRequest({ model: 'wan3.0-video', protocol: 'dashscope', mode: 'i2v', durationSec: 5, refCount: 0 }).code, 'I2V_NEEDS_REFERENCE')
  assert.equal(validateVideoRequest({ model: 'veo-3.1', protocol: 'gemini', mode: 't2v', durationSec: 5, refCount: 0 }).ok, false)
  assert.deepEqual(resolutionFor('9:16', '1080p'), { width: 1080, height: 1920 })
})

test('default subtitles use clean transparent-background style (no opaque box / bubble)', () => {
  const subs = [{ id: 's1', start: 0, end: 2.5, text: '第一句台词' }, { id: 's2', start: 2.5, end: 5, text: '第二句\n换行测试' }]
  const srt = buildSrt(subs)
  assert.match(srt, /00:00:00,000 --> 00:00:02,500/)
  assert.match(srt, /第二句 换行测试/)
  const ass = buildAss(subs)
  const styleLine = ass.split('\n').find(l => l.startsWith('Style: Default'))
  const cols = styleLine.split(',')
  // BorderStyle column (index 15 in ASS Style format) must be 1 (outline+shadow, transparent background).
  assert.equal(cols[15], '1')
  assert.match(styleLine, /Microsoft YaHei/)
  assert.doesNotMatch(styleLine, /Emoji/i)
})

test('JSON extraction and context budget media degradation work', () => {
  assert.deepEqual(extractJson('前言\n```json\n{"a":1,"b":"[x]"}\n```\n后记'), { a: 1, b: '[x]' })
  const msgs = [{ role: 'user', content: [{ type: 'text', text: '看图' }, ...Array.from({ length: 6 }, () => ({ type: 'image', attachment: {} }))] }]
  const out = applyContextBudget(msgs, { contextWindowTokens: 8192, mediaClampRatio: 0.5 })
  assert.equal(out.degraded > 0, true)
  assert.ok(out.messages[0].content.some(b => b.type === 'text'))
})

test('script gate, confirmation version binding and shot split semantics', async () => {
  const { service } = await makeService()
  const { project } = await service.createProject({ title: '测试短剧', goal: '强冲突短剧', kind: 'short_drama' })
  assert.equal(project.requireScriptConfirmation, true)
  assert.equal(canProduceMedia(project), false)

  // Image generation blocked before confirmation (even before checking model profile).
  await assert.rejects(() => service.generateShotImage({ projectId: project.id, shotId: 'nonexistent' }), (e) => e.code === 'SCRIPT_CONFIRMATION_REQUIRED')
  const p0 = service.store.getProject(project.id)
  p0.storyboard = [{ id: 'sh1', index: 1, title: '镜头1', durationSec: 5, status: 'draft', imageAssetId: '', videoAssetId: '', characterIds: [] }]
  service.store.putProject(p0)
  await assert.rejects(() => service.generateShotVideo({ projectId: project.id, shotId: 'sh1' }), (e) => e.code === 'SCRIPT_CONFIRMATION_REQUIRED')

  // Empty script cannot be confirmed.
  const emptyProj = (await service.createProject({ title: '空剧本', kind: 'short_drama' })).project
  await assert.rejects(() => service.confirmScript({ projectId: emptyProj.id }), (e) => e.code === 'SCRIPT_EMPTY')
  await service.updateScript({ projectId: project.id, patch: { scriptText: '第一场：主角推门而入……' } })
  const confirmed = await service.confirmScript({ projectId: project.id })
  assert.equal(confirmed.scriptConfirmed, true)
  const vConfirmed = service.store.getProject(project.id).scriptVersion

  // Editing shot split or description does NOT pause confirmed media stage.
  await service.updateShot({ projectId: project.id, shotId: 'sh1', patch: { description: '改成推镜头开场' } })
  assert.equal(canProduceMedia(service.store.getProject(project.id)), true)

  // Editing script text invalidates confirmation and bumps scriptVersion.
  const upd = await service.updateScript({ projectId: project.id, patch: { synopsis: '新梗概：主角其实是卧底' } })
  assert.equal(upd.scriptConfirmed, false)
  assert.ok(service.store.getProject(project.id).scriptVersion > vConfirmed)
  await service.close()
})

test('agent script modifications create reversible review cards, user edits do not', async () => {
  const scriptA = { title: 'T', logline: '旧梗概', synopsis: '旧简介', characters: [], scenes: [], episodes: [{ title: '第一集', summary: '旧', scriptText: '旧剧本' }] }
  const scriptB = { ...scriptA, logline: '新梗概', episodes: [{ title: '第一集', summary: '新', scriptText: '全新剧本' }] }
  const { service } = await makeService({}, [textChunks(JSON.stringify(scriptA)), textChunks(JSON.stringify(scriptB))])
  const { project } = await service.createProject({ title: '审阅测试', kind: 'short_drama', requireScriptConfirmation: false })
  await service.generateScript({ projectId: project.id, by: 'user' })
  assert.equal(service.listReviews({ projectId: project.id, status: 'pending' }).reviews.length, 0)

  const genB = await service.generateScript({ projectId: project.id, by: 'agent' })
  assert.ok(genB.reviewId)
  assert.equal(service.store.getProject(project.id).script.logline, '新梗概')
  const revs = service.listReviews({ projectId: project.id, status: 'pending' }).reviews
  assert.equal(revs.length, 1)
  assert.equal(revs[0].kind, 'text')
  await service.reviewDecision({ projectId: project.id, reviewIds: [revs[0].id], decision: 'undo' })
  assert.equal(service.store.getProject(project.id).script.logline, '旧梗概')
  assert.equal(service.store.state.reviews[genB.reviewId].status, 'undone')
  await service.close()
})

test('paid production confirmation card gates billing until approved', async () => {
  const { service } = await makeService({ settings: { requireProductionConfirmation: true } })
  // Register a tiny 1x1 PNG through global fetch mock.
  const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='
  const origFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/images/generations')) {
      return { ok: true, text: async () => JSON.stringify({ data: [{ b64_json: pngB64 }] }) }
    }
    throw new Error('unexpected network in test: ' + url)
  }
  try {
    service.saveSettings({
      requireProductionConfirmation: true,
      imageProfileId: 'img_prof_1',
      profiles: [{ id: 'img_prof_1', kind: 'image', protocol: 'openai-compatible', baseUrl: 'https://mock.invalid/v1', model: 'gpt-image-1' }],
    })
    const { project } = await service.createProject({ title: '付费测试', kind: 'short_drama', requireScriptConfirmation: false })
    const p = service.store.getProject(project.id)
    p.storyboard = [{ id: 'sh1', index: 1, title: '开场', durationSec: 5, imagePrompt: 'a sunrise', status: 'draft', characterIds: [], refAssetIds: [] }]
    service.store.putProject(p)

    const first = await service.generateShotImage({ projectId: project.id, shotId: 'sh1', by: 'agent' })
    assert.equal(first.confirmationRequired, true)
    assert.ok(first.confirmation.totalCny > 0)
    assert.equal(service.store.projectJobs(project.id).length, 0, 'must not start billable job before approval')

    const cancelled = await service.decideConfirmation({ confirmationId: first.confirmation.id, decision: 'cancel' })
    assert.equal(cancelled.confirmation.status, 'cancelled')
    assert.equal(service.store.projectJobs(project.id).length, 0)

    const second = await service.generateShotImage({ projectId: project.id, shotId: 'sh1', by: 'agent' })
    const approved = await service.decideConfirmation({ confirmationId: second.confirmation.id, decision: 'approve' })
    assert.equal(approved.confirmation.status, 'approved')
    const done = await service.waitForJob(approved.result.job.id, 20000)
    assert.equal(done.status, 'done')
    const updatedShot = service.store.getProject(project.id).storyboard[0]
    assert.ok(updatedShot.imageAssetId)
    assert.ok(fs.existsSync(service.store.getAsset(updatedShot.imageAssetId).filePath))
    assert.ok(service.listReviews({ projectId: project.id }).reviews.some(r => r.kind === 'media' && r.status === 'pending'))
  } finally {
    globalThis.fetch = origFetch
    await service.close()
  }
})

test('timeline manual editing reflows clips and supports split/trim/subtitle ops', async () => {
  const { service } = await makeService()
  const { project } = await service.createProject({ title: '剪辑项目', kind: 'edit' })
  await service.uploadAsset({ projectId: project.id, filename: 'note.txt', buffer: Buffer.from('demo') })
  const assets = service.listAssets({ projectId: project.id }).assets
  const a1 = assets[0]
  const r = service.applyTimelineOps({
    projectId: project.id,
    ops: [
      { type: 'addClip', assetId: a1.id, duration: 6 },
      { type: 'addClip', assetId: a1.id, duration: 4, transitionIn: true },
      { type: 'splitClip', clipId: '', atOffset: 2 },
    ],
  })
  assert.equal(r.timeline.clips.length, 2)
  const ids = r.timeline.clips.map(c => c.id)
  service.applyTimelineOps({
    projectId: project.id,
    ops: [
      { type: 'splitClip', clipId: ids[0], atOffset: 2 },
      { type: 'updateSubtitle', subtitleId: 'missing', text: 'x' },
      { type: 'addSubtitle', text: '干净字幕', start: 0, end: 2 },
      { type: 'addOverlay', text: '大字标题', start: 1, end: 4 },
    ],
  })
  const tl = service.getTimeline({ projectId: project.id })
  assert.equal(tl.timeline.clips.length, 3)
  assert.equal(tl.timeline.clips[1].start, 2)
  assert.equal(tl.timeline.subtitles.length, 1)
  assert.equal(tl.timeline.overlays.length, 1)
  await service.close()
})

test('DSH tools registration and Agent multi-turn tool loop work through ctx.tools + ctx.llm', async () => {
  const { service, ctx } = await makeService()
  const registered = new Map()
  const toolsCtx = { tools: { register: (def) => { registered.set(def.name, def); return () => registered.delete(def.name) } } }
  const dispose = registerTools(toolsCtx, service)
  assert.ok(registered.has('creator_project'))
  assert.ok(registered.has('creator_generate'))
  assert.equal(registered.get('creator_review').parameters.properties.action, undefined)

  // Queue a tool call then a final natural-language reply for AgentDock loop.
  ctx.pushLlm(
    [
      { type: 'block-end', index: 0, block: { type: 'tool-call', id: 'call_1', name: 'creator_project', arguments: '{"action":"create","title":"从工具创建","kind":"edit"}' } },
      { type: 'finish', reason: { kind: 'tool-calls' } },
    ],
    textChunks('已为你创建好剪辑项目「从工具创建」，可以直接导入素材开始剪辑。'),
  )
  const chat = await runAgentChat(service, { projectId: (await service.createProject({ title: '宿主项目' })).project.id, message: '帮我再建一个素材剪辑项目' })
  assert.equal(chat.ok, true)
  assert.match(chat.reply, /从工具创建/)
  assert.ok(chat.toolLog.some(t => t.name === 'creator_project' && t.ok))
  assert.ok(service.listProjects().projects.some(p => p.title === '从工具创建'))

  // Also exercise the direct tool executor with CreatorError normalization.
  const def = buildToolDefs(service).find(d => d.name === 'creator_script')
  const direct = await def.execute({ action: 'update', projectId: 'nonexistent_project', patch: {} }, {})
  assert.equal(direct.ok, false)
  assert.ok(direct.error)
  dispose()
  assert.equal(registered.size, 0)
  await service.close()
})

test('timeline restore (undo/redo), asset edits, capability matrix, step jobs and live chat state', async () => {
  const { service, ctx } = await makeService()
  const { project } = await service.createProject({ title: '扩展能力', kind: 'edit', templateId: 'vlog-highlight' })
  assert.equal(project.ratio, '16:9')
  const applied = service.applyTemplate({ projectId: project.id, templateId: 'product-showcase' })
  assert.equal(applied.project.ratio, '9:16')

  const up = await service.uploadAsset({ projectId: project.id, filename: 'clip.mp4', buffer: Buffer.from('fake') })
  const assetId = up.asset.id
  const edited = service.updateAsset({ assetId, patch: { name: '新名字', tags: '猫, 搞笑' } })
  assert.equal(edited.asset.name, '新名字')
  assert.deepEqual(edited.asset.tags, ['猫', '搞笑'])

  service.applyTimelineOps({ projectId: project.id, ops: [{ type: 'addClip', assetId, duration: 5 }, { type: 'addSubtitle', text: 'A', start: 0, end: 2 }] })
  const snapshot = JSON.parse(JSON.stringify(service.store.getProject(project.id).timeline))
  service.applyTimelineOps({ projectId: project.id, ops: [{ type: 'removeClip', clipId: snapshot.clips[0].id }, { type: 'removeSubtitle', subtitleId: snapshot.subtitles[0].id }] })
  assert.equal(service.getTimeline({ projectId: project.id }).timeline.clips.length, 0)
  const restored = service.applyTimelineOps({ projectId: project.id, ops: [{ type: 'restoreTimeline', timeline: snapshot }] })
  assert.equal(restored.restored, true)
  assert.equal(restored.timeline.clips.length, 1)
  assert.equal(restored.timeline.clips[0].id, snapshot.clips[0].id)
  assert.equal(restored.timeline.subtitles.length, 1)

  const matrix = service.capabilityMatrix()
  assert.ok(matrix.video.length >= 10)
  assert.ok(matrix.video.every(r => typeof r.match === 'string'))
  assert.deepEqual(matrix.r2vReferenceOrder, ['storyboard', 'lineup', 'character', 'scene', 'prop'])

  ctx.pushLlm(textChunks('好的'))
  const job = service.startAgentChat({ projectId: project.id, message: '测试' })
  const done = await service.waitForJob(job.job.id, 20000)
  assert.equal(done.status, 'done', done.error)
  const live = service.chatState({ projectId: project.id })
  assert.equal(live.running, false)
  assert.ok(Array.isArray(live.steps))

  ctx.pushLlm(textChunks(JSON.stringify({ title: 'T', logline: 'l', synopsis: 's', characters: [], scenes: [], episodes: [{ title: '第一集', summary: 'x', scriptText: 'y' }] })))
  const step = service.startStep({ projectId: project.id, step: 'script', args: { prompt: '写一个' } })
  const stepDone = await service.waitForJob(step.job.id, 20000)
  assert.equal(stepDone.status, 'done', stepDone.error)
  assert.equal(service.store.getProject(project.id).script.episodes.length, 1)
  await service.close()
})

test('real ffmpeg pipeline synthesizes and renders a multi-clip subtitled MP4', async (t) => {
  const tools = detectTools()
  if (!tools.ffmpeg.ok || !tools.ffprobe.ok) {
    t.skip('ffmpeg not available in environment')
    return
  }
  const dir = makeTempDir('ffmpeg')
  const srcVideo = path.join(dir, 'source.mp4')
  execFileSync(tools.ffmpeg.path, [
    '-y', '-f', 'lavfi', '-i', 'testsrc=duration=4:size=640x360:rate=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', srcVideo,
  ], { stdio: 'ignore', timeout: 60000 })

  const { service } = await makeService({ settings: { ffmpegPath: tools.ffmpeg.path } })
  const { project } = await service.createProject({ title: '合成验证', kind: 'edit', ratio: '16:9', resolution: '720p' })
  const imp = await service.importAssetFromPath({ projectId: project.id, filePath: srcVideo })
  const aid = imp.asset.id
  service.applyTimelineOps({
    projectId: project.id,
    ops: [
      { type: 'addClip', assetId: aid, duration: 2, sourceStart: 0, transitionIn: false },
      { type: 'addClip', assetId: aid, duration: 2, sourceStart: 1, transitionIn: true },
      { type: 'addSubtitle', text: '第一镜测试字幕', start: 0, end: 1.9 },
      { type: 'addSubtitle', text: '第二镜干净字幕', start: 2.1, end: 3.9 },
      { type: 'addOverlay', text: 'CREATOR TEST', start: 0.5, end: 3.5 },
    ],
  })
  const r = service.startRender({ projectId: project.id })
  const done = await service.waitForJob(r.job.id, 120000)
  assert.equal(done.status, 'done', `render failed: ${done.error}`)
  assert.ok(fs.existsSync(done.result.filePath))
  const info = await probeMedia(done.result.filePath, service.settings)
  assert.equal(info.hasVideo, true)
  assert.ok(info.durationSec > 3 && info.durationSec < 5, `duration was ${info.durationSec}`)
  assert.equal(info.width, 1280)
  assert.equal(info.height, 720)
  await service.close()
})

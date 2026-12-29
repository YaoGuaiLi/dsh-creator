import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

/** Minimal React-compatible runtime: enough to execute render paths without a DOM. */
function makeStubReact() {
  const state = { component: '', index: 0, override: null, hooks: 0 }
  return {
    __state: state,
    createElement(type, props, ...children) {
      const flat = children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false && c !== true)
      return { type, props: props || {}, children: flat }
    },
    useState(initial) {
      const index = state.index++
      state.hooks += 1
      if (state.override) {
        const forced = state.override(state.component, index, initial)
        if (forced !== undefined) return [forced, () => {}]
      }
      const value = typeof initial === 'function' ? initial() : initial
      return [value, () => {}]
    },
    useEffect() { state.hooks += 1 },
    useMemo(fn) { return fn() },
    useRef(initial) { return { current: initial } },
    useCallback(fn) { return fn },
  }
}

function loadClientModule() {
  const captured = []
  const fakeWindow = {
    __ModuleLoader__: { load(def) { captured.push(def) } },
    addEventListener() {},
    removeEventListener() {},
  }
  const prev = globalThis.window
  globalThis.window = fakeWindow
  globalThis.__DSH_CREATOR_TEST__ = true
  try {
    const src = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
    // eslint-disable-next-line no-new-func
    new Function('window', src)(fakeWindow)
  } finally {
    globalThis.window = prev
  }
  assert.equal(captured.length, 1, 'client.js must register exactly one lazy module')
  assert.equal(captured[0].id, 'dsh-creator')
  return captured[0]
}

function makeFakeCtx(locale = 'zh') {
  const registrations = []
  return {
    registrations,
    slots: {
      inject(_slot, callback) { callback() },
      register(options, component) { registrations.push({ ...options, component }) },
    },
    locale: {
      getLocale: () => ({ locale }),
      subscribe: () => () => {},
      register: () => {},
      bind: () => (key) => key,
    },
    layout: { selectPanel() {} },
  }
}

function makeFixture(kind = 'short_drama') {
  const project = {
    id: 'proj_1',
    title: '冒烟测试短剧',
    goal: '一个快节奏短剧',
    kind,
    ratio: '16:9',
    resolution: '720p',
    style: '电影感',
    requireScriptConfirmation: kind === 'short_drama',
    scriptConfirmed: kind !== 'short_drama',
    scriptVersion: 2,
    confirmedScriptVersion: kind === 'short_drama' ? null : 2,
    script: {
      logline: '一句话梗概',
      synopsis: '故事简介',
      scriptText: '第一场 客厅 日 内',
      characters: [{ id: 'c1', name: '女主', role: '主角', appearance: '黑发风衣', anchorPrompt: 'x', anchorAssetId: 'a_img' }],
      scenes: [{ id: 's1', name: '客厅', description: '暖光', anchorPrompt: 'x', anchorAssetId: '' }],
      episodes: [{ id: 'e1', title: '第一集', summary: '梗概', scriptText: '正文' }],
    },
    storyboard: [{
      id: 'sh1', index: 1, title: '开场', shotType: '中景', cameraMovement: '推镜', durationSec: 5,
      description: '主角推门而入', imagePrompt: 'prompt', videoPrompt: 'motion', dialogue: '台词', narration: '',
      subtitle: '字幕文案', imageAssetId: 'a_img', videoAssetId: 'a_vid', refAssetIds: ['a_img'], status: 'video_ready',
    }, {
      id: 'sh2', index: 2, title: '对峙', shotType: '特写', cameraMovement: '固定', durationSec: 4,
      description: '', imagePrompt: '', videoPrompt: '', dialogue: '', narration: '', subtitle: '',
      imageAssetId: '', videoAssetId: '', refAssetIds: [], status: 'draft',
    }],
    timeline: {
      clips: [
        { id: 'cl1', trackId: 'video', assetId: 'a_vid', shotId: 'sh1', label: '#1 开场', start: 0, duration: 5, sourceStart: 0, volume: 1, transitionIn: true },
        { id: 'cl2', trackId: 'video', assetId: 'a_vid', shotId: 'sh2', label: '#2 对峙', start: 5, duration: 4, sourceStart: 1, volume: 0.8 },
      ],
      subtitles: [{ id: 'su1', clipId: 'cl1', shotId: 'sh1', start: 0.1, end: 4.9, text: '第一句字幕' }],
      overlays: [{ id: 'ov1', type: 'text', text: '标题大字', start: 0, end: 3, fontSize: 30, color: 'white', enabled: true }],
      audioTracks: [{ id: 'au1', assetId: 'a_aud', kind: 'music', start: 0, volume: 0.5 }],
      subtitleStyle: { fontSize: 18, outline: 1.5, shadow: 2, bottomMarginV: 48 },
    },
    workGraph: [
      { key: 'script', label: '剧本与蓝图', kind: 'script', status: 'done' },
      { key: 'anchors', label: '一致性资产 (1/2)', kind: 'anchors', status: 'paused', holdReason: '等待剧本确认' },
      { key: 'video_sh1', label: '#1 镜头视频', kind: 'shot_video', status: 'done' },
      { key: 'video_sh2', label: '#2 镜头视频', kind: 'shot_video', status: 'paused', holdReason: '等待剧本确认', shotId: 'sh2' },
      { key: 'timeline', label: '时间线编排', kind: 'timeline', status: 'ready' },
      { key: 'render', label: '合成成片', kind: 'render', status: 'ready' },
    ],
    updatedAt: new Date().toISOString(),
  }
  return {
    project,
    scriptAllowed: kind !== 'short_drama',
    assets: [
      { id: 'a_img', kind: 'image', name: '分镜图 #1', url: '/dsh-creator/media/x.png', prompt: 'p', durationSec: 0, role: 'storyboard', tags: ['分镜'] },
      { id: 'a_vid', kind: 'video', name: '镜头视频 #1', url: '/dsh-creator/media/x.mp4', durationSec: 5, width: 1280, height: 720, role: 'shot_video', analysis: { summary: '画面摘要', transcript: '人声转写', suggestedSegments: [{ start: 0, end: 3, reason: '高光' }] } },
      { id: 'a_aud', kind: 'audio', name: '配乐', url: '/dsh-creator/media/x.mp3', durationSec: 10 },
    ],
    reviews: [
      { id: 'r1', kind: 'media', title: '镜头视频 #1', summary: 'AI 生成', status: 'pending', asset: { id: 'a_vid', kind: 'video', url: '/dsh-creator/media/x.mp4' }, locator: { tab: 'storyboard', targetId: 'sh1' } },
      { id: 'r2', kind: 'text', title: 'Agent 修改剧本', status: 'kept', beforeText: '旧', afterText: '新', locator: { tab: 'script' }, feedback: '节奏太慢' },
    ],
    confirmations: [{ id: 'pc1', title: '视频生产确认', totalCny: 3.5, currency: 'CNY', status: 'pending', items: [{ label: '镜头 #1', model: 'wan3.0-video', params: { mode: 'r2v' }, estimatedCost: { totalCny: 3.5 } }] }],
    jobs: [
      { id: 'j1', type: 'shot_video', label: '生成视频 #1', status: 'running', progress: 40, stage: '生成中' },
      { id: 'j2', type: 'render', label: '合成成片', status: 'done', progress: 100, stage: '完成' },
    ],
    renders: [{ id: 'rd1', title: '冒烟测试短剧', status: 'done', createdAt: new Date().toISOString(), durationSec: 9, width: 1280, height: 720, url: '/dsh-creator/media/final.mp4', srtUrl: '/dsh-creator/media/final.srt' }],
    chat: [
      { role: 'user', content: '帮我写剧本' },
      { role: 'assistant', content: '已生成剧本', toolLog: [{ name: 'creator_script', ok: true }, { name: 'creator_project', ok: false }] },
      { role: 'assistant', content: '出错了', error: true },
    ],
    templates: [{ id: 'cat-launch', name: '非正式发布会', description: '模板描述', kind: 'general', ratio: '16:9' }],
    settings: { requireProductionConfirmation: true },
  }
}

function makeRenderer(React) {
  const budget = { nodes: 0 }
  function render(node, depth = 0) {
    if (node === null || node === undefined || typeof node !== 'object') return
    if (budget.nodes++ > 60000) throw new Error('render budget exceeded (possible infinite tree)')
    if (depth > 80) throw new Error('render depth exceeded')
    if (Array.isArray(node)) { for (const child of node) render(child, depth); return }
    if (typeof node.type === 'function') {
      const prevComponent = React.__state.component
      const prevIndex = React.__state.index
      React.__state.component = node.type.name || 'anonymous'
      React.__state.index = 0
      let out
      try { out = node.type(node.props || {}) }
      finally {
        React.__state.component = prevComponent
        React.__state.index = prevIndex
      }
      render(out, depth + 1)
      return
    }
    for (const child of node.children || []) render(child, depth)
  }
  const counted = (label, node) => {
    const before = budget.nodes
    render(node)
    return budget.nodes - before
  }
  return { render, counted, budget }
}

function load() {
  const def = loadClientModule()
  const React = makeStubReact()
  const mod = def.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected module request: ${name}`)
  })
  return { React, mod }
}

const HEALTH = {
  models: { llm: { configured: true, detail: 'deepseek-chat' }, image: { configured: true, detail: 'wanx' }, video: { configured: false, detail: '未配置' } },
  settings: { requireProductionConfirmation: true, contextWindowTokens: 131072, mediaClampRatio: 0.5, mediaObservationDegradeEnabled: true, profiles: [{ id: 'p1', kind: 'image', name: 'img', model: 'wanx', protocol: 'dashscope' }] },
  llmProviders: [{ id: 'deepseek', name: 'DeepSeek' }],
  degraded: false,
  missing: [],
  dataDir: '/tmp/creator',
}

test('client module registers the sidebar panel and main workbench through DSH slots', () => {
  const { mod } = load()
  assert.deepEqual(mod.inject, ['slots', 'locale', 'layout'])
  const ctx = makeFakeCtx()
  mod.apply(ctx)

  const sidebar = ctx.registrations.find(r => r.name === 'sidebar.panellist' && r.id === 'creator')
  assert.ok(sidebar, 'sidebar.panellist entry "creator" must be registered')
  assert.equal(typeof sidebar.label, 'function')
  assert.equal(sidebar.label(), 'Creator 视频创作')
  assert.equal(typeof sidebar.component, 'function')

  const main = ctx.registrations.find(r => r.name === 'main' && r.key === 'creator')
  assert.ok(main, 'main panel "creator" must be registered')
  assert.equal(typeof main.component, 'function')
  for (const name of ['CreatorApp', 'HomeView', 'WorkspaceView', 'BlueprintView', 'WorkbenchView', 'AssetsView', 'RightRail', 'ModelConfigModal']) {
    assert.equal(typeof mod.__test[name], 'function', `${name} must be exposed for tests`)
  }
})

test('translator switches between Chinese defaults and the English dictionary', () => {
  const { mod } = load()
  const zh = mod.__test.makeTranslator(makeFakeCtx('zh-CN'))
  const en = mod.__test.makeTranslator(makeFakeCtx('en-US'))
  assert.equal(zh('nav.workbench', '工作台'), '工作台')
  assert.equal(en('nav.workbench', '工作台'), 'Workbench')
  assert.equal(en('unknown.key', '回退中文'), '回退中文')

  const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')
  // Keys built dynamically (for example `t('kind.' + kind, …)`) end with a dot and are skipped.
  const usedKeys = new Set([...source.matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)].map(m => m[1]).filter(key => !key.endsWith('.')))
  const missing = [...usedKeys].filter(key => !(key in mod.__test.STRINGS.en)).sort()
  assert.deepEqual(missing, [], 'every t() key must exist in the English dictionary')
})

test('home view renders without runtime errors', () => {
  const { React, mod } = load()
  const ctx = makeFakeCtx()
  mod.apply(ctx)
  const main = ctx.registrations.find(r => r.name === 'main' && r.key === 'creator')
  const { counted } = makeRenderer(React)
  const nodes = counted('home', main.component())
  assert.ok(nodes > 60, `home view produced only ${nodes} nodes`)
  assert.ok(React.__state.hooks > 10)
})

test('workspace renders every view with realistic project data', () => {
  const { React, mod } = load()
  const { counted } = makeRenderer(React)
  const t = (key, zh) => zh
  const noop = () => {}
  const counts = {}
  for (const view of ['blueprint', 'workbench', 'assets', 'final']) {
    counts[view] = counted(`workspace/${view}`, { type: mod.__test.WorkspaceView, props: {
      projectId: 'proj_1', autoIntent: null, onBack: noop, ctx: makeFakeCtx(), t, health: HEALTH,
      onOpenModelConfig: noop, onOpenShortcuts: noop, initialData: makeFixture(), initialView: view,
    }, children: [] })
  }
  const editCounts = counted('workspace/edit', { type: mod.__test.WorkspaceView, props: {
    projectId: 'proj_2', autoIntent: null, onBack: noop, ctx: makeFakeCtx(), t, health: HEALTH,
    onOpenModelConfig: noop, onOpenShortcuts: noop, initialData: makeFixture('edit'), initialView: 'blueprint',
  }, children: [] })
  for (const [label, count] of Object.entries(counts)) assert.ok(count >= 40, `${label} rendered only ${count} nodes`)
  assert.ok(editCounts >= 40, `edit blueprint rendered only ${editCounts} nodes`)
})

test('blueprint, storyboard, workbench, inspector, assets and rail panels render in every state', () => {
  const { React, mod } = load()
  const C = mod.__test
  const { counted } = makeRenderer(React)
  const data = makeFixture()
  const t = (key, zh) => zh
  const noop = () => {}
  const refresh = async () => {}
  const playback = { get: () => ({ time: 1.5, playing: false }), set: noop, subscribe: () => () => {} }
  playback.store = playback
  const counts = {}
  const el = (component, props) => ({ type: component, props, children: [] })

  for (const tab of ['script', 'storyboard']) {
    counts[`blueprint/${tab}`] = counted(`blueprint/${tab}`, el(C.BlueprintView, {
      data, t, health: HEALTH, refresh, onOpenAsset: noop, onSelectionText: noop, onNavigate: noop, onContinue: noop, onAddSegment: noop, onAddRef: noop, initialCenterTab: tab,
    }))
  }
  counts.storyboard = counted('storyboard', el(C.StoryboardGrid, { data, t, refresh, onOpenAsset: noop, selectedShotId: 'sh1', onSelectShot: noop, onAddRef: noop }))

  const selections = [
    null,
    { type: 'clip', id: 'cl1' },
    { type: 'subtitle', id: 'su1' },
    { type: 'overlay', id: 'ov1' },
    { type: 'audio', id: 'au1' },
    { type: 'shot', id: 'sh1' },
  ]
  for (const selection of selections) {
    const label = `workbench/${selection ? selection.type : 'none'}`
    counts[label] = counted(label, el(C.WorkbenchView, {
      data, t, playback, selection, onSelect: noop, onCommit: noop, onAddRef: noop, canUndo: true, canRedo: false, onUndo: noop, onRedo: noop, onOpenAsset: noop,
    }))
    counts[`inspector/${selection ? selection.type : 'none'}`] = counted(`inspector/${selection ? selection.type : 'none'}`, el(C.ElementInspector, { data, t, selection, time: 1.5, onCommit: noop, onSelect: noop, onOpenAsset: noop }))
  }
  counts['workbench/rendered'] = counted('workbench/rendered', el(C.WorkbenchView, {
    data, t, playback, selection: null, onSelect: noop, onCommit: noop, onAddRef: noop, canUndo: false, canRedo: true, onUndo: noop, onRedo: noop, onOpenAsset: noop, initialShowRendered: true,
  }))

  counts.assets = counted('assets', el(C.AssetsView, { data, t, refresh, onAddRef: noop, onCommit: noop }))
  counts.final = counted('final', el(C.FinalCutView, { data, t, refresh }))

  const live = { running: true, steps: [{ name: 'creator_script', ok: true }, { name: 'creator_generate', ok: false }], text: '正在生成剧本…' }
  for (const tab of ['agent', 'review', 'tasks']) {
    counts[`rail/${tab}`] = counted(`rail/${tab}`, el(C.RightRail, {
      data, t, health: HEALTH, refresh, contextRefs: [{ type: 'shot', id: 'sh1', label: '@#1 开场' }, { type: 'range', label: '0–3s' }, { type: 'text', label: '文本：片段', text: '片段' }],
      onAddRef: noop, onRemoveRef: noop, live, onJump: noop, initialTab: tab,
    }))
  }
  counts.agent = counted('agent', el(C.AgentDock, { data, t, health: HEALTH, refresh, contextRefs: [], onAddRef: noop, onRemoveRef: noop, live }))
  counts.tray = counted('tray', el(C.DecisionTray, { data, t, refresh, onJump: noop }))
  counts.tasks = counted('tasks', el(C.TaskQueue, { data, t, refresh }))
  counts.modelModal = counted('modelModal', el(C.ModelConfigModal, { health: HEALTH, onSaved: noop, onClose: noop }))
  counts.shortcuts = counted('shortcuts', el(C.ShortcutsModal, { onClose: noop }))

  for (const [label, count] of Object.entries(counts)) {
    assert.ok(count >= 5, `${label} rendered only ${count} nodes`)
  }
  assert.ok(counts['rail/review'] > 20, 'review tab must render review cards')
  assert.ok(counts['workbench/clip'] > counts['workbench/none'], 'selected clip must add inspector controls')
})

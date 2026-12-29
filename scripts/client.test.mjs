import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

/** Minimal React-compatible runtime: enough to execute render paths without a DOM. */
function makeStubReact() {
  const state = { component: '', index: 0, override: null, hooks: 0 }
  const React = {
    __state: state,
    createElement(type, props, ...children) {
      const flat = children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false && c !== true)
      return { type, props: props || {}, children: flat }
    },
    useState(initial) {
      const i = state.index++
      state.hooks += 1
      if (state.override) {
        const forced = state.override(state.component, i, initial)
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
  return React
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

function makeFakeCtx() {
  const registrations = []
  const ctx = {
    registrations,
    slots: {
      inject(_slot, callback) { callback() },
      register(options, component) { registrations.push({ ...options, component }) },
    },
    locale: {
      getLocale: () => ({ locale: 'zh' }),
      subscribe: () => () => {},
      register: () => {},
      bind: () => (key) => key,
    },
    layout: { selectPanel() {} },
  }
  return ctx
}

function makeFixture() {
  const project = {
    id: 'proj_1',
    title: '冒烟测试短剧',
    goal: '一个快节奏短剧',
    kind: 'short_drama',
    ratio: '16:9',
    resolution: '720p',
    style: '电影感',
    requireScriptConfirmation: true,
    scriptConfirmed: false,
    scriptVersion: 2,
    confirmedScriptVersion: null,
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
      subtitleStyle: {},
    },
    workGraph: [
      { key: 'script', label: '剧本与蓝图', kind: 'script', status: 'done' },
      { key: 'anchors', label: '一致性资产 (1/2)', kind: 'anchors', status: 'paused', holdReason: '等待剧本确认' },
      { key: 'video_sh1', label: '#1 镜头视频', kind: 'shot_video', status: 'done' },
      { key: 'video_sh2', label: '#2 镜头视频', kind: 'shot_video', status: 'paused', holdReason: '等待剧本确认' },
      { key: 'timeline', label: '时间线编排', kind: 'timeline', status: 'ready' },
      { key: 'render', label: '合成成片', kind: 'render', status: 'ready' },
    ],
    updatedAt: new Date().toISOString(),
  }
  const data = {
    project,
    scriptAllowed: false,
    assets: [
      { id: 'a_img', kind: 'image', name: '分镜图 #1', url: '/dsh-creator/media/x.png', prompt: 'p', durationSec: 0, role: 'storyboard' },
      { id: 'a_vid', kind: 'video', name: '镜头视频 #1', url: '/dsh-creator/media/x.mp4', durationSec: 5, width: 1280, height: 720, role: 'shot_video', analysis: { summary: '画面摘要', transcript: '人声转写', suggestedSegments: [{ start: 0, end: 3, reason: '高光' }] } },
      { id: 'a_aud', kind: 'audio', name: '配乐', url: '/dsh-creator/media/x.mp3', durationSec: 10 },
    ],
    reviews: [
      { id: 'r1', kind: 'media', title: '镜头视频 #1', summary: 'AI 生成', status: 'pending', asset: { id: 'a_vid', kind: 'video', url: '/dsh-creator/media/x.mp4' }, locator: { tab: 'storyboard', targetId: 'sh1' } },
      { id: 'r2', kind: 'text', title: 'Agent 修改剧本', status: 'kept', beforeText: '旧', afterText: '新', locator: { tab: 'script' } },
    ],
    confirmations: [{ id: 'pc1', title: '视频生产确认', totalCny: 3.5, status: 'pending', items: [{ label: '镜头 #1', model: 'wan3.0-video', estimatedCost: { totalCny: 3.5 } }] }],
    jobs: [
      { id: 'j1', type: 'shot_video', label: '生成视频 #1', status: 'running', progress: 40, stage: '生成中' },
      { id: 'j2', type: 'render', label: '合成成片', status: 'done', progress: 100, stage: '完成' },
    ],
    renders: [{ id: 'rd1', title: '冒烟测试短剧', status: 'done', createdAt: new Date().toISOString(), durationSec: 9, width: 1280, height: 720, url: '/dsh-creator/media/final.mp4' }],
    chat: [
      { role: 'user', content: '帮我写剧本' },
      { role: 'assistant', content: '已生成剧本', toolLog: [{ name: 'creator_script', ok: true }, { name: 'creator_project', ok: false }] },
    ],
    templates: [{ id: 'cat-launch', name: '非正式发布会', description: '模板描述', kind: 'general', ratio: '16:9' }],
    settings: { requireProductionConfirmation: true },
  }
  return data
}

function makeRenderer(React) {
  const budget = { nodes: 0 }
  function render(node, depth = 0) {
    if (node === null || node === undefined || typeof node !== 'object') return
    if (budget.nodes++ > 30000) throw new Error('render budget exceeded (possible infinite tree)')
    if (depth > 60) throw new Error('render depth exceeded')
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
  return { render, budget }
}

test('client module registers the sidebar panel and main workbench through DSH slots', () => {
  const def = loadClientModule()
  const React = makeStubReact()
  const mod = def.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected module request: ${name}`)
  })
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
  assert.equal(typeof mod.__test.CreatorApp, 'function')
})

test('home view renders without runtime errors', () => {
  const def = loadClientModule()
  const React = makeStubReact()
  const mod = def.factory(() => React)
  const ctx = makeFakeCtx()
  mod.apply(ctx)
  const main = ctx.registrations.find(r => r.name === 'main' && r.key === 'creator')
  const { render, budget } = makeRenderer(React)

  render(main.component())
  assert.ok(budget.nodes > 50, `home view produced only ${budget.nodes} nodes`)
  assert.ok(React.__state.hooks > 10)
})

test('every workbench panel renders with realistic project data', () => {
  const def = loadClientModule()
  const React = makeStubReact()
  const mod = def.factory(() => React)
  const data = makeFixture()
  const { render, budget } = makeRenderer(React)
  const noop = () => {}
  const refresh = async () => {}
  const notify = () => {}
  const addRef = () => {}
  const health = {
    models: { llm: { configured: true, detail: 'deepseek-chat' }, image: { configured: false, detail: '未配置' } },
    settings: { requireProductionConfirmation: true, profiles: [{ id: 'p1', kind: 'image', name: 'img', model: 'wanx', protocol: 'dashscope' }], contextWindowTokens: 131072, mediaClampRatio: 0.5 },
    llmProviders: [{ id: 'deepseek', name: 'DeepSeek' }],
    degraded: false,
    missing: [],
  }
  const C = mod.__test
  const counts = {}
  const renderCounted = (label, node) => {
    const before = budget.nodes
    render(node)
    counts[label] = budget.nodes - before
  }
  // Components must be entered through the renderer so hook context (name/index) is set.
  const asElement = (component, props) => ({ type: component, props, children: [] })

  // Direct component renders
  renderCounted('ScriptPanel', asElement(C.ScriptPanel, { data, refresh, notify }))
  renderCounted('StoryboardPanel', asElement(C.StoryboardPanel, { data, refresh, notify, addRef, onSelectShot: noop, selectedShotId: 'sh1' }))
  renderCounted('AssetsPanel', asElement(C.AssetsPanel, { data, refresh, notify, addRef, onSelectAsset: noop }))
  renderCounted('SourceIntelPanel', asElement(C.SourceIntelPanel, { data, refresh, notify }))
  renderCounted('TimelineEditor/clip', asElement(C.TimelineEditor, { data, refresh, notify, selection: { type: 'clip', id: 'cl1' }, setSelection: noop, contextRefs: [{ type: 'range', label: '0–3s' }], addRef }))
  renderCounted('TimelineEditor/subtitle', asElement(C.TimelineEditor, { data, refresh, notify, selection: { type: 'subtitle', id: 'su1' }, setSelection: noop, contextRefs: [], addRef }))
  renderCounted('TimelineEditor/overlay', asElement(C.TimelineEditor, { data, refresh, notify, selection: { type: 'overlay', id: 'ov1' }, setSelection: noop, contextRefs: [], addRef }))
  renderCounted('ModelConfigModal', asElement(C.ModelConfigModal, { health, onSaved: noop, onClose: noop, notify }))

  // Right panel: agent / review / tasks tabs
  for (const tab of ['agent', 'review', 'tasks']) {
    React.__state.override = (name, index) => (name === 'RightPanel' && index === 0 ? tab : undefined)
    renderCounted(`RightPanel/${tab}`, asElement(C.RightPanel, { data, refresh, contextRefs: [{ type: 'shot', id: 'sh1', label: '@#1 开场' }], removeRef: noop, addRef, notify, onJumpLocator: noop }))
  }

  // Full workspace with each left tab
  for (const leftTab of ['script', 'storyboard', 'assets', 'source']) {
    React.__state.override = (name, index) => {
      if (name === 'WorkspaceView' && index === 0) return data
      if (name === 'WorkspaceView' && index === 1) return leftTab
      return undefined
    }
    renderCounted(`WorkspaceView/${leftTab}`, asElement(C.WorkspaceView, { projectId: data.project.id, autoIntent: null, onBack: noop, health, onOpenModelConfig: noop, notify, t: (k) => k }))
  }
  React.__state.override = null

  // Every panel must produce a non-trivial tree (guards against silent early returns).
  for (const [label, count] of Object.entries(counts)) {
    assert.ok(count >= 8, `${label} rendered only ${count} nodes`)
  }
  assert.ok(counts['WorkspaceView/script'] > counts['ScriptPanel'], 'workspace must compose its left column panels')
  assert.ok(counts['RightPanel/review'] > 10, 'review tab must render review cards')
  assert.ok(budget.nodes > 400, `workspace renders produced only ${budget.nodes} nodes`)
})

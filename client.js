// ---- 00-head.js ----
/* dsh-creator browser client — native React workbench.
 * Generated from src/client/*.js by scripts/build-client.mjs; edit the fragments, not this file. */
window.__ModuleLoader__.load({
  id: 'dsh-creator',
  factory(require) {
    const React = require('react')
    const { createElement: h, useState, useEffect, useMemo, useRef, useCallback } = React

    const NS = 'dsh-creator'
    const API = '/dsh-creator'
    const R2V_ORDER = ['storyboard', 'lineup', 'character', 'scene', 'prop']
    const KIND_KEYS = ['short_drama', 'edit', 'general']
    const RATIO_KEYS = ['16:9', '9:16', '1:1', '4:3', '3:4']
    const RESOLUTION_KEYS = ['480p', '720p', '1080p']

    // ---- tiny external store (playhead, toasts) ------------------------------
    function createStore(initial) {
      let state = initial
      const subscribers = new Set()
      return {
        get: () => state,
        set(patch) {
          const next = typeof patch === 'function' ? patch(state) : { ...state, ...patch }
          if (next === state) return
          state = next
          for (const fn of [...subscribers]) fn(state)
        },
        subscribe(fn) {
          subscribers.add(fn)
          return () => { subscribers.delete(fn) }
        },
      }
    }

    function useStore(store, selector) {
      const select = selector || ((s) => s)
      const [value, setValue] = useState(() => select(store.get()))
      const selectRef = useRef(select)
      selectRef.current = select
      useEffect(() => store.subscribe((s) => {
        const next = selectRef.current(s)
        setValue(prev => (Object.is(prev, next) ? prev : next))
      }), [store])
      return value
    }

    // ---- helpers --------------------------------------------------------------
    const cls = (...parts) => parts.filter(Boolean).join(' ')
    const uid = (prefix) => `${prefix || 'id'}_${Math.random().toString(36).slice(2, 9)}`
    const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value))
    const cloneJson = (value) => {
      try { return JSON.parse(JSON.stringify(value)) } catch { return null }
    }

    function fmtTime(sec, withFrames) {
      const total = Math.max(0, Number(sec) || 0)
      const m = Math.floor(total / 60)
      const s = Math.floor(total % 60)
      const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      if (!withFrames) return base
      const frames = Math.floor((total - Math.floor(total)) * 30)
      return `${base}:${String(frames).padStart(2, '0')}`
    }

    function fmtDate(iso) {
      if (!iso) return ''
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return ''
      const pad = (n) => String(n).padStart(2, '0')
      return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
    }

    function fmtBytes(n) {
      const v = Number(n) || 0
      if (v < 1024) return `${v} B`
      if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`
      if (v < 1024 * 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`
      return `${(v / 1024 / 1024 / 1024).toFixed(2)} GB`
    }

    function fmtMoney(value, currency) {
      const n = Number(value) || 0
      return `${currency === 'USD' ? '$' : '¥'}${n.toFixed(2)}`
    }

    function timelineDuration(tl) {
      let max = 0
      for (const c of tl.clips || []) max = Math.max(max, (c.start || 0) + (c.duration || 0))
      for (const o of tl.overlays || []) max = Math.max(max, o.end || 0)
      for (const s of tl.subtitles || []) max = Math.max(max, s.end || 0)
      return Math.round(max * 100) / 100
    }

    function useMediaQuery(query) {
      const read = () => {
        try { return Boolean(window.matchMedia && window.matchMedia(query).matches) } catch { return false }
      }
      const [matches, setMatches] = useState(read)
      useEffect(() => {
        let mql = null
        try { mql = window.matchMedia ? window.matchMedia(query) : null } catch { mql = null }
        if (!mql) return undefined
        const onChange = (e) => setMatches(Boolean(e.matches))
        setMatches(Boolean(mql.matches))
        if (mql.addEventListener) mql.addEventListener('change', onChange)
        else if (mql.addListener) mql.addListener(onChange)
        return () => {
          if (mql.removeEventListener) mql.removeEventListener('change', onChange)
          else if (mql.removeListener) mql.removeListener(onChange)
        }
      }, [query])
      return matches
    }

    function usePersistentState(key, initial) {
      const [value, setValue] = useState(() => {
        try {
          const raw = window.localStorage.getItem(key)
          return raw === null ? initial : JSON.parse(raw)
        } catch { return initial }
      })
      const update = useCallback((next) => {
        setValue(prev => {
          const resolved = typeof next === 'function' ? next(prev) : next
          try { window.localStorage.setItem(key, JSON.stringify(resolved)) } catch { /* storage unavailable */ }
          return resolved
        })
      }, [key])
      return [value, update]
    }

    // ---- Host API -------------------------------------------------------------
    async function rpc(method, args) {
      const res = await fetch(`${API}/rpc`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ method, args: args || {} }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || body.ok === false) {
        const err = new Error(body.error || `HTTP ${res.status}`)
        err.code = body.code
        throw err
      }
      return body.result
    }

    async function uploadAssetFile(projectId, file) {
      const res = await fetch(`${API}/upload?projectId=${encodeURIComponent(projectId)}&filename=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': file.type || 'application/octet-stream' },
        body: file,
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || body.ok === false) throw new Error(body.error || `上传失败 HTTP ${res.status}`)
      return body.result.asset
    }

    function subscribeProjectEvents(projectId, onChange) {
      if (typeof EventSource === 'undefined') return () => {}
      let source
      try { source = new EventSource(`${API}/events?projectId=${encodeURIComponent(projectId)}`) } catch { return () => {} }
      const handler = () => onChange()
      source.addEventListener('change', handler)
      return () => {
        try { source.removeEventListener('change', handler); source.close() } catch { /* already closed */ }
      }
    }

    /** Project snapshot with SSE push, polling fallback and change-only state updates. */
    function useProjectData(projectId, seed) {
      const [data, setData] = useState(seed || null)
      const [error, setError] = useState('')
      const [loading, setLoading] = useState(true)
      const seqRef = useRef(0)
      const lastJsonRef = useRef('')
      const refresh = useCallback(async () => {
        const seq = ++seqRef.current
        try {
          const snap = await rpc('getProjectSnapshot', { projectId })
          if (seq !== seqRef.current) return
          const json = JSON.stringify(snap)
          if (json !== lastJsonRef.current) {
            lastJsonRef.current = json
            setData(snap)
          }
          setError('')
        } catch (e) {
          if (seq === seqRef.current) setError(e.message || String(e))
        } finally {
          if (seq === seqRef.current) setLoading(false)
        }
      }, [projectId])
      useEffect(() => {
        setLoading(true)
        lastJsonRef.current = ''
        refresh()
      }, [refresh])
      useEffect(() => {
        let timer = null
        const dispose = subscribeProjectEvents(projectId, () => {
          clearTimeout(timer)
          timer = setTimeout(refresh, 300)
        })
        const poll = setInterval(refresh, 3500)
        return () => { dispose(); clearTimeout(timer); clearInterval(poll) }
      }, [projectId, refresh])
      return { data, error, loading, refresh }
    }

    // ---- toasts ---------------------------------------------------------------
    const toastStore = createStore({ items: [] })

    function notify(text, tone) {
      const item = { id: uid('toast'), text: String(text || ''), tone: tone || 'info' }
      toastStore.set(s => ({ items: [...s.items.slice(-4), item] }))
      setTimeout(() => toastStore.set(s => ({ items: s.items.filter(i => i.id !== item.id) })), tone === 'error' ? 6500 : 4200)
    }

    function safe(fn, fallback) {
      try { return fn() } catch { return fallback }
    }

// ---- 05-i18n.js ----
    // ---- i18n: Chinese is the embedded default; English comes from this dictionary ----
    const EN = {
      'nav.projects': 'Projects',
      'nav.blueprint': 'Blueprint',
      'nav.workbench': 'Workbench',
      'nav.assets': 'Assets',
      'nav.final': 'Final cut',
      'nav.modelConfig': 'Model settings',
      'nav.continue': 'Continue production',
      'nav.render': 'Render final cut',
      'nav.more': 'More',
      'stage.pending': 'Script pending',
      'stage.confirmed': 'Script confirmed',
      'stage.open': 'Full pipeline open',
      'stage.confirm': 'Confirm script & allow production',
      'stage.back': 'Back to script stage',
      'stage.hint': 'Script stage is active: only the script and shot notes are editable, while image and video generation stay paused. Confirm the script to resume; confirmed storyboard splits are kept.',
      'home.title': 'Creator Studio',
      'home.subtitle': 'You bring the goal, the footage and the direction — the Agent plans, generates, edits and renders.',
      'home.goal': 'e.g. a fast-paced short drama with a warm ending, or cut these clips into a 1-minute highlight reel',
      'home.launch': 'Launch Agent',
      'home.launching': 'Creating…',
      'home.projects': 'My projects',
      'home.templates': 'Templates',
      'home.inspiration': 'Start from an example',
      'home.search': 'Search projects…',
      'home.sortUpdated': 'Recently updated',
      'home.sortCreated': 'Recently created',
      'home.sortTitle': 'By name',
      'home.empty': 'No projects yet. Describe an idea or drop footage above, then click "Launch Agent".',
      'home.import': 'Import project',
      'home.upload': 'Upload files',
      'home.path': 'Local path',
      'home.url': 'Link',
      'home.scriptFirst': 'Write the script first, confirm before image/video generation',
      'home.style': 'Visual style (optional)',
      'home.name': 'Project name (optional)',
      'home.open': 'Open studio',
      'home.preview': 'Preview final cut',
      'home.duplicate': 'Duplicate',
      'home.delete': 'Delete',
      'home.confirmDelete': 'Confirm delete?',
      'home.degraded': 'Degraded mode: {{tools}} is missing, so local media processing and rendering are unavailable.',
      'kind.short_drama': 'Short drama',
      'kind.edit': 'Footage edit',
      'kind.general': 'General',
      'script.title': 'Script & blueprint',
      'script.logline': 'Logline',
      'script.synopsis': 'Synopsis',
      'script.episodes': 'Episodes',
      'script.addEpisode': 'Add episode',
      'script.characters': 'Characters & consistency anchors',
      'script.scenes': 'Scene anchors',
      'script.generate': 'AI write / rewrite script',
      'script.import': 'Import script text',
      'script.save': 'Save',
      'script.empty': 'No script yet. Describe the goal and click "AI write / rewrite script", or ask the Agent on the right.',
      'script.body': 'Script body (scenes, actions, dialogue)',
      'guide.title': 'Production guide',
      'guide.models': 'Configure image and video models',
      'guide.script': 'Write the script',
      'guide.confirm': 'Confirm the script',
      'guide.anchors': 'Generate consistency anchors',
      'guide.storyboard': 'Split the storyboard',
      'guide.videos': 'Generate shot videos',
      'guide.render': 'Render the final cut',
      'wb.preview': 'Preview',
      'wb.timeline': 'Timeline',
      'wb.inspector': 'Element details',
      'wb.noSelection': 'Select a timeline element to refine it; it is attached to the Agent context automatically.',
      'wb.split': 'Split',
      'wb.delete': 'Delete',
      'wb.addSubtitle': 'Subtitle',
      'wb.addOverlay': 'Text motion',
      'wb.addAudio': 'Music / audio',
      'wb.rebuild': 'Rebuild from shots',
      'wb.snap': 'Snap',
      'wb.zoom': 'Zoom',
      'wb.showRendered': 'Show final cut',
      'wb.backToDraft': 'Back to draft preview',
      'wb.duration': 'Duration',
      'wb.sourceStart': 'Source in',
      'wb.volume': 'Volume',
      'wb.transition': 'Fade in',
      'wb.motion': 'Motion',
      'wb.opacity': 'Opacity',
      'wb.muted': 'Mute',
      'wb.subtitleText': 'Subtitle text',
      'wb.subtitleStyle': 'Subtitle style',
      'wb.overlayText': 'Overlay text',
      'wb.fontSize': 'Font size',
      'wb.color': 'Color',
      'wb.posY': 'Vertical position',
      'wb.emptyTimeline': 'The timeline is empty. Generate shot videos, or add assets from the Assets view.',
      'assets.all': 'All',
      'assets.video': 'Video',
      'assets.image': 'Image',
      'assets.audio': 'Audio',
      'assets.drop': 'Drop files here, or click to upload',
      'assets.analyzeAll': 'Analyze all',
      'assets.analyze': 'Analyze',
      'assets.addToTimeline': 'Add to timeline',
      'assets.search': 'Search names, tags, summaries or speech',
      'assets.none': 'No matching assets',
      'assets.understanding': 'Understanding',
      'assets.transcript': 'Transcript',
      'assets.highlights': 'Highlights',
      'agent.title': 'Agent dock',
      'agent.placeholder': 'Describe the change, @ to reference objects, Enter to send (Shift+Enter for a new line)',
      'agent.send': 'Send',
      'agent.stop': 'Stop',
      'agent.working': 'Agent is working',
      'agent.review': 'Review',
      'agent.tasks': 'Tasks',
      'agent.keep': 'Keep',
      'agent.undo': 'Undo',
      'agent.keepAll': 'Keep all',
      'agent.undoAll': 'Undo all',
      'agent.viewOriginal': 'Jump to source',
      'agent.pending': 'Pending',
      'agent.kept': 'Kept',
      'agent.undone': 'Undone',
      'agent.trayEmpty': 'The review tray is empty. Agent-generated media and text edits land here for Keep or Undo; your own edits apply immediately.',
      'agent.estimate': 'Estimate',
      'agent.costNote': 'Costs are local estimates from public list prices; your provider bill is authoritative. Nothing is submitted until you click Continue.',
      'agent.continue': 'Continue',
      'agent.cancel': 'Cancel',
      'agent.jobs': 'Background jobs',
      'agent.renders': 'Final cuts & export',
      'agent.export': 'Export project',
      'agent.saveTemplate': 'Save as template',
      'agent.downloadMp4': 'Download MP4',
      'agent.downloadSrt': 'Download SRT',
      'agent.addSelection': 'Add to chat',
      'agent.undoWithFeedback': 'Undo & send feedback',
      'model.matrix': 'Model matrix',
      'model.profiles': 'Generation models',
      'model.advanced': 'Advanced',
      'model.add': 'Add profile',
      'model.save': 'Save settings',
      'model.prodConfirm': 'Production confirmation cards before paid image/video calls',
      'model.ffmpeg': 'ffmpeg executable path',
      'model.contextWindow': 'Context window token budget',
      'model.mediaClamp': 'Inline media budget ratio per message',
      'model.degrade': 'Degrade inline media when over budget',
      'shortcuts.title': 'Keyboard shortcuts',
      'common.close': 'Close',
      'common.cancel': 'Cancel',
      'common.save': 'Save',
      'common.loading': 'Loading…',
      'common.retry': 'Retry',
      'common.none': 'None',
    }

    const STRINGS = { en: EN, zh: {} }

    function makeTranslator(ctx) {
      const bound = safe(() => (ctx.locale && typeof ctx.locale.bind === 'function' ? ctx.locale.bind(NS) : null), null)
      const readLocale = () => safe(() => {
        const snap = ctx.locale && (ctx.locale.getLocale ? ctx.locale.getLocale() : (ctx.locale.getSnapshot ? ctx.locale.getSnapshot() : null))
        return String((snap && (snap.locale || snap.id)) || 'zh')
      }, 'zh')
      return (key, zh) => {
        if (bound) {
          try {
            const value = bound(key)
            if (typeof value === 'string' && value && value !== key) return value
          } catch { /* fall through to the embedded dictionary */ }
        }
        if (readLocale().toLowerCase().startsWith('en') && EN[key]) return EN[key]
        return zh === undefined ? key : zh
      }
    }

// ---- 10-styles.js ----
    // ---- stylesheet: DSH theme tokens everywhere; fixed colours only for the video stage ----
    const CSS = `
.dc-app{position:relative;display:flex;flex-direction:column;height:100%;width:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:13px;line-height:1.5;-webkit-font-smoothing:antialiased}
.dc-app *{box-sizing:border-box}
.dc-app button,.dc-app input,.dc-app textarea,.dc-app select{font-family:inherit}
.dc-scroll{overflow:auto;scrollbar-width:thin;min-height:0}
.dc-row{display:flex;align-items:center;gap:8px;min-width:0}
.dc-col{display:flex;flex-direction:column;gap:8px;min-width:0}
.dc-wrap{flex-wrap:wrap}
.dc-grow{flex:1;min-width:0}
.dc-spacer{flex:1}
.dc-muted{color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-small{font-size:12px}
.dc-tiny{font-size:11px}
.dc-bold{font-weight:600}
.dc-ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dc-clamp3{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dc-divider{width:1px;height:18px;margin:0 2px;flex:none;background:var(--dsw-alias-border-l1,rgba(128,128,128,.28))}
.dc-link-btn{border:none;background:none;padding:0;color:var(--dsw-alias-brand-primary,#247bbf);font-size:11.5px;cursor:pointer}
.dc-link-btn:hover{text-decoration:underline}
.dc-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}
.dc-field{display:flex;flex-direction:column;gap:3px;min-width:0}
.dc-field-label{font-size:11px;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-card{background:var(--dsw-alias-bg-layer-1,#f6f7f9);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));border-radius:10px;padding:12px}
.dc-section{display:flex;flex-direction:column;gap:10px}
.dc-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.dc-section-title{font-size:14px;font-weight:600}

.dc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.26));background:var(--dsw-alias-bg-layer-1,#f6f7f9);color:var(--dsw-alias-label-primary,#1f2328);font-size:12.5px;line-height:1;white-space:nowrap;cursor:pointer;text-decoration:none;transition:background .14s,border-color .14s,color .14s,box-shadow .14s}
.dc-btn:hover{background:var(--dsw-alias-bg-layer-2,#eceef2)}
.dc-btn:disabled{opacity:.5;cursor:not-allowed}
.dc-btn:focus-visible,.dc-input:focus-visible,.dc-textarea:focus-visible,.dc-select:focus-visible,.dc-tab:focus-visible,.dc-seg button:focus-visible,.dc-menu-item:focus-visible,.dc-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#247bbf);outline-offset:1px}
.dc-btn-primary{background:var(--dsw-alias-brand-primary,#247bbf);border-color:var(--dsw-alias-brand-primary,#247bbf);color:#fff}
.dc-btn-primary:hover{background:var(--dsw-alias-brand-primary,#247bbf);filter:brightness(1.08)}
.dc-btn-warn{background:var(--dsw-alias-state-warn-primary,#d97706);border-color:transparent;color:#fff}
.dc-btn-warn:hover{background:var(--dsw-alias-state-warn-primary,#d97706);filter:brightness(1.06)}
.dc-btn-danger{color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-btn-ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-btn-ghost:hover{background:color-mix(in srgb,currentColor 9%,transparent);color:var(--dsw-alias-label-primary,#1f2328)}
.dc-btn-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 40%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}
.dc-btn-sm{height:25px;padding:0 8px;font-size:11.5px;border-radius:6px;gap:4px}
.dc-btn-lg{height:36px;padding:0 18px;font-size:13.5px;border-radius:9px}
.dc-btn-icon{width:30px;padding:0}
.dc-btn-icon.dc-btn-sm{width:25px}

.dc-input,.dc-select,.dc-textarea{width:100%;padding:6px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.28));background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:12.5px;outline:none;transition:border-color .14s,box-shadow .14s}
.dc-input:focus,.dc-select:focus,.dc-textarea:focus{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-input-sm{height:25px;padding:0 7px;font-size:11.5px}
.dc-input-ghost{border-color:transparent;background:transparent;padding:3px 6px}
.dc-input-ghost:hover{border-color:var(--dsw-alias-border-l1,rgba(128,128,128,.25))}
.dc-textarea{resize:vertical;min-height:56px;line-height:1.55}
.dc-inline-input{display:inline-flex;align-items:center;gap:5px;height:27px;padding:0 3px 0 7px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.28));border-radius:7px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-secondary,#6e7781);min-width:0}
.dc-inline-input .dc-input{height:24px;padding:0;border:none;background:transparent;box-shadow:none}
.dc-inline-input .dc-input:focus{box-shadow:none}
.dc-range{accent-color:var(--dsw-alias-brand-primary,#247bbf);height:16px;min-width:60px}

.dc-seg{display:inline-flex;padding:2px;gap:2px;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-seg button{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 11px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#6e7781);font-size:12px;cursor:pointer;white-space:nowrap;transition:background .14s,color .14s}
.dc-seg button:hover{color:var(--dsw-alias-label-primary,#1f2328)}
.dc-seg button.active{background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.12)}
.dc-seg-sm button{height:22px;padding:0 8px;font-size:11.5px}

.dc-tabs{display:flex;align-items:center;gap:2px;min-width:0}
.dc-tab{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border:none;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary,#6e7781);font-size:12.5px;cursor:pointer;white-space:nowrap;position:relative;transition:background .14s,color .14s}
.dc-tab:hover{background:color-mix(in srgb,currentColor 8%,transparent);color:var(--dsw-alias-label-primary,#1f2328)}
.dc-tab-active{color:var(--dsw-alias-label-primary,#1f2328);font-weight:600}
.dc-tab-active::after{content:"";position:absolute;left:8px;right:8px;bottom:-1px;height:2px;border-radius:2px;background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-tab-badge{min-width:16px;height:16px;padding:0 4px;border-radius:999px;font-size:10px;line-height:16px;text-align:center;background:color-mix(in srgb,currentColor 14%,transparent);color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-tab-badge-amber{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 20%,transparent);color:var(--dsw-alias-state-warn-primary,#b45309)}
.dc-tab-badge-blue{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 18%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}

.dc-pill{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 7px;border-radius:999px;border:none;font-size:10.5px;line-height:1;white-space:nowrap;background:color-mix(in srgb,currentColor 10%,transparent);color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-pill-green{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 16%,transparent);color:var(--dsw-alias-state-success-primary,#059669)}
.dc-pill-amber{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 18%,transparent);color:var(--dsw-alias-state-warn-primary,#b45309)}
.dc-pill-red{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 16%,transparent);color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-pill-blue{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 15%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}

.dc-badges{display:inline-flex;align-items:center;gap:7px;padding:3px 6px;border-radius:7px;cursor:pointer}
.dc-badges:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-badge{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:600;letter-spacing:.02em;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-badge-dot{width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.45}
.dc-badge-ok{color:var(--dsw-alias-state-success-primary,#059669)}
.dc-badge-missing{color:var(--dsw-alias-state-warn-primary,#b45309)}
.dc-badge-ok .dc-badge-dot,.dc-badge-missing .dc-badge-dot{opacity:1}

.dc-switch{width:32px;height:18px;flex:none;padding:0;border:none;border-radius:999px;background:color-mix(in srgb,currentColor 28%,transparent);position:relative;cursor:pointer;transition:background .15s}
.dc-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-switch::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .15s}
.dc-switch[aria-checked="true"]::after{left:16px}
.dc-switch:disabled{opacity:.5;cursor:not-allowed}

.dc-bar{height:5px;border-radius:999px;background:color-mix(in srgb,currentColor 14%,transparent);overflow:hidden;position:relative}
.dc-bar>div{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary,#247bbf);transition:width .25s}
.dc-bar-indeterminate>div{width:35%;position:absolute;top:0;bottom:0;animation:dc-indeterminate 1.2s ease-in-out infinite}
@keyframes dc-indeterminate{0%{left:-35%}100%{left:100%}}
.dc-ring{color:var(--dsw-alias-state-success-primary,#10b981)}
.dc-spin{display:inline-block;flex:none;border:2px solid color-mix(in srgb,currentColor 25%,transparent);border-top-color:currentColor;border-radius:50%;animation:dc-spin .7s linear infinite}
@keyframes dc-spin{to{transform:rotate(360deg)}}
.dc-skeleton{display:flex;flex-direction:column;gap:8px}
.dc-skeleton-line{border-radius:6px;background:linear-gradient(90deg,color-mix(in srgb,currentColor 8%,transparent) 25%,color-mix(in srgb,currentColor 16%,transparent) 37%,color-mix(in srgb,currentColor 8%,transparent) 63%);background-size:400% 100%;animation:dc-shimmer 1.4s ease infinite}
@keyframes dc-shimmer{0%{background-position:100% 50%}100%{background-position:0 50%}}
.dc-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:34px 16px}
.dc-empty-icon{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,currentColor 8%,transparent);color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-chip{display:inline-flex;align-items:center;gap:5px;max-width:100%;height:22px;padding:0 4px 0 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);color:var(--dsw-alias-brand-primary,#247bbf);font-size:11px}
.dc-chip-x{border:none;background:none;padding:0 3px;color:inherit;font-size:13px;line-height:1;cursor:pointer}
.dc-banner{display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:9px;font-size:12px}
.dc-banner-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 14%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 35%,transparent)}
.dc-media-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px;background:#0b0f17;color:#94a3b8;text-align:center}
.dc-kbd{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,currentColor 10%,transparent);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.25))}

.dc-mask{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.46)}
.dc-modal{display:flex;flex-direction:column;max-height:92%;background:var(--dsw-alias-bg-base,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));border-radius:14px;box-shadow:0 22px 60px rgba(0,0,0,.28);overflow:hidden}
.dc-modal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-modal-body{padding:16px 18px;display:flex;flex-direction:column;gap:14px}
.dc-modal-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-menu-wrap{position:relative;display:inline-flex}
.dc-menu{position:absolute;top:100%;margin-top:4px;min-width:176px;padding:4px;background:var(--dsw-alias-bg-overlay,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.32));border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,.18);z-index:40}
.dc-menu-right{right:0}
.dc-menu-left{left:0}
.dc-menu-item{display:flex;align-items:center;gap:8px;width:100%;padding:6px 9px;border:none;border-radius:7px;background:transparent;color:inherit;font-size:12.5px;cursor:pointer;text-align:left}
.dc-menu-item:hover{background:color-mix(in srgb,currentColor 9%,transparent)}
.dc-menu-item:disabled{opacity:.5;cursor:not-allowed}
.dc-menu-danger{color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-menu-divider{height:1px;margin:4px 2px;background:var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-toasts{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);z-index:80;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.dc-toast{display:flex;align-items:center;gap:7px;max-width:min(560px,84%);padding:8px 13px;border-radius:9px;font-size:12.5px;color:#fff;background:rgba(30,41,59,.95);box-shadow:0 10px 28px rgba(0,0,0,.26)}
.dc-toast-error{background:rgba(185,28,28,.96)}
.dc-toast-success{background:rgba(5,150,105,.96)}

.dc-home{position:relative;display:flex;flex-direction:column;height:100%}
.dc-hero{position:relative;padding:40px 32px 26px;background:radial-gradient(1100px 420px at 50% -140px,color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 18%,transparent),transparent 70%)}
.dc-hero-inner{max-width:960px;margin:0 auto;display:flex;flex-direction:column;gap:10px}
.dc-hero-title{font-size:26px;font-weight:700;letter-spacing:-.01em;text-align:center}
.dc-hero-sub{max-width:720px;margin:0 auto 8px;font-size:13.5px;text-align:center;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-composer{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;background:var(--dsw-alias-bg-base,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.22));box-shadow:0 10px 34px rgba(0,0,0,.06)}
.dc-composer-goal{min-height:92px;font-size:14.5px;border-color:transparent;background:color-mix(in srgb,currentColor 4%,transparent)}
.dc-home-body{display:flex;flex-direction:column;gap:26px;width:100%;max-width:1120px;margin:0 auto;padding:6px 32px 64px}
.dc-home-corner{position:absolute;top:12px;right:16px;display:flex;gap:8px;z-index:2}
.dc-template-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.dc-template-card{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));background:var(--dsw-alias-bg-layer-1,#f6f7f9);color:inherit;text-align:left;cursor:pointer;transition:border-color .15s,transform .15s,box-shadow .15s}
.dc-template-card:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 55%,transparent);transform:translateY(-1px);box-shadow:0 6px 18px rgba(0,0,0,.06)}
.dc-template-card.active{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.dc-project-card{border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-base,#fff);transition:transform .15s,box-shadow .15s,border-color .15s}
.dc-project-card:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 45%,transparent);box-shadow:0 10px 26px rgba(0,0,0,.08)}
.dc-project-cover{position:relative;aspect-ratio:16/9;overflow:hidden;background:#0b0f17;cursor:pointer}
.dc-project-cover img,.dc-project-cover video{display:block;width:100%;height:100%;object-fit:cover}
.dc-project-cover-fallback{display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:rgba(255,255,255,.72);background:linear-gradient(135deg,#1e293b,#334155)}
.dc-project-cover-badges{position:absolute;top:8px;left:8px;display:flex;gap:5px}
.dc-project-progress{position:absolute;left:0;right:0;bottom:0}
.dc-project-progress .dc-bar{height:4px;border-radius:0;background:rgba(255,255,255,.28)}
.dc-project-body{display:flex;flex-direction:column;gap:2px;padding:10px 12px 12px}

.dc-workspace{position:relative;display:flex;flex-direction:column;height:100%;min-height:0}
.dc-topbar{display:flex;align-items:center;gap:8px;height:50px;padding:0 12px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-ws-body{position:relative;display:flex;flex:1;min-height:0}
.dc-ws-main{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0}
.dc-ws-rail{display:flex;flex-direction:column;width:372px;flex:none;min-height:0;border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));background:var(--dsw-alias-bg-base,#fff)}
.dc-ws-rail-drawer{position:absolute;top:0;right:0;bottom:0;z-index:20;box-shadow:-12px 0 32px rgba(0,0,0,.14)}
.dc-selection-pill{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:8px;max-width:80%;padding:6px 8px 6px 12px;border-radius:999px;background:var(--dsw-alias-bg-overlay,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));box-shadow:0 10px 28px rgba(0,0,0,.18)}

.dc-blueprint{display:flex;flex-direction:column;height:100%;min-height:0}
.dc-stage{display:flex;align-items:center;gap:10px;padding:7px 14px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-stage-open{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 9%,transparent);color:var(--dsw-alias-state-success-primary,#059669)}
.dc-stage-confirmed{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 9%,transparent);color:var(--dsw-alias-state-success-primary,#059669)}
.dc-stage-pending{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 12%,transparent)}
.dc-bp-body{display:grid;grid-template-columns:minmax(230px,270px) minmax(0,1fr) minmax(280px,330px);flex:1;min-height:0}
.dc-bp-left,.dc-bp-center,.dc-bp-right{display:flex;flex-direction:column;gap:12px;padding:12px;min-height:0}
.dc-bp-left{border-right:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-bp-right{border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-guide{display:flex;flex-direction:column;gap:8px}
.dc-guide-steps{display:flex;flex-direction:column;gap:2px}
.dc-guide-step{display:flex;align-items:center;gap:8px;padding:4px 6px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);font-size:12px;text-align:left;cursor:pointer}
.dc-guide-step:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-guide-check{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex:none;border-radius:50%;border:1.5px solid var(--dsw-alias-border-l2,rgba(128,128,128,.5));color:#fff}
.dc-guide-step.done{color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-guide-step.done .dc-guide-check{background:var(--dsw-alias-state-success-primary,#10b981);border-color:transparent}
.dc-episodes{display:flex;flex-direction:column;gap:8px}
.dc-episode-list{display:flex;flex-direction:column;gap:3px}
.dc-episode{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid transparent;border-radius:8px;cursor:pointer}
.dc-episode:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.dc-episode.active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 35%,transparent)}
.dc-episode-index{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-script-body{font-family:var(--dsh-font-family-code,var(--dsh-font-family-mono,ui-monospace,Menlo,Consolas,monospace));font-size:12.5px;line-height:1.7}
.dc-anchor-card{display:flex;gap:8px;padding:7px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));background:var(--dsw-alias-bg-base,#fff)}
.dc-anchor-thumb{width:54px;height:54px;flex:none;overflow:hidden;border-radius:7px;background:#0b0f17;cursor:pointer}
.dc-anchor-thumb img{display:block;width:100%;height:100%;object-fit:cover}
.dc-graph{display:flex;flex-direction:column;gap:8px}
.dc-graph-list{display:flex;flex-direction:column;gap:2px;max-height:260px;overflow:auto}
.dc-graph-node{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px;cursor:pointer}
.dc-graph-node:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.dc-graph-dot{width:8px;height:8px;flex:none;border-radius:50%;background:var(--dsw-alias-state-idle-primary,#9aa1ab)}
.dc-graph-done .dc-graph-dot{background:var(--dsw-alias-state-success-primary,#10b981)}
.dc-graph-ready .dc-graph-dot{background:var(--dsw-alias-brand-primary,#247bbf);opacity:.6}
.dc-graph-running .dc-graph-dot{background:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 25%,transparent)}
.dc-graph-paused .dc-graph-dot{background:var(--dsw-alias-state-warn-primary,#f59e0b)}
.dc-graph-paused{color:var(--dsw-alias-label-secondary,#6e7781)}

.dc-shot-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.dc-shot-card{overflow:hidden;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:11px;background:var(--dsw-alias-bg-base,#fff);cursor:pointer;transition:border-color .15s,box-shadow .15s,transform .15s}
.dc-shot-card:hover{transform:translateY(-1px);box-shadow:0 8px 22px rgba(0,0,0,.07)}
.dc-shot-card.selected{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-shot-thumb{position:relative;background:#0b0f17}
.dc-shot-index,.dc-shot-status{position:absolute;top:6px;padding:1px 6px;border-radius:6px;background:rgba(0,0,0,.62);color:#fff;font-size:10.5px}
.dc-shot-index{left:6px;font-size:11px;font-weight:600}
.dc-shot-status{right:6px}
.dc-shot-status-video{background:rgba(5,150,105,.92)}
.dc-shot-status-image{background:rgba(36,123,191,.92)}
.dc-shot-body{display:flex;flex-direction:column;gap:3px;padding:9px 10px 10px}
.dc-shot-sub{color:var(--dsw-alias-label-primary,#1f2328)}
.dc-shot-actions{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:6px}
.dc-ref-chip{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.3));background:transparent;color:inherit;font-size:11.5px;cursor:pointer}
.dc-ref-chip.active{border-color:var(--dsw-alias-brand-primary,#247bbf);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 14%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}

.dc-workbench{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;padding:10px}
.dc-monitor{display:flex;flex-direction:column;gap:6px;flex:none}
.dc-preview-stage{position:relative;display:flex;align-items:center;justify-content:center;width:100%;max-height:36vh;aspect-ratio:16/9;margin:0 auto;overflow:hidden;border-radius:10px;background:#070b12}
.dc-stage-composite{display:flex;align-items:center;justify-content:center;width:100%;height:100%}
.dc-stage-video,.dc-stage-image{display:block;max-width:100%;max-height:100%;background:#000}
.dc-stage-placeholder{display:flex;flex-direction:column;align-items:center;gap:6px;padding:16px;color:#94a3b8;text-align:center}
.dc-stage-subtitle{position:absolute;left:8%;right:8%;bottom:7%;padding:0;background:transparent;color:#fff;font-size:clamp(12px,2.1vw,22px);font-weight:500;line-height:1.35;text-align:center;text-shadow:0 1px 2px rgba(0,0,0,.9),0 0 4px rgba(0,0,0,.7);pointer-events:none}
.dc-stage-overlay{position:absolute;left:8%;right:8%;font-weight:700;text-align:center;text-shadow:0 2px 5px rgba(0,0,0,.85);pointer-events:none}
.dc-transport{display:flex;align-items:center;gap:4px;padding:2px 4px}
.dc-timecode{margin-left:8px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;font-variant-numeric:tabular-nums}

.dc-timeline{display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-height:170px}
.dc-tl-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dc-tl-scroll{position:relative;flex:1;min-height:0;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-layer-1,#f6f7f9)}
.dc-tl-inner{position:relative;min-width:100%;padding-bottom:6px}
.dc-tl-row{display:flex;align-items:stretch}
.dc-tl-label{position:sticky;left:0;z-index:3;display:flex;align-items:center;gap:5px;width:96px;flex:none;padding:0 8px;font-size:11px;color:var(--dsw-alias-label-secondary,#6e7781);background:var(--dsw-alias-bg-layer-1,#f6f7f9)}
.dc-tl-ruler{position:relative;height:24px;cursor:pointer;user-select:none}
.dc-tl-tick{position:absolute;top:0;bottom:0;padding-left:3px;border-left:1px solid color-mix(in srgb,currentColor 14%,transparent);font-size:10px;line-height:22px;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-tl-tick.major{border-left-color:color-mix(in srgb,currentColor 30%,transparent)}
.dc-tl-lane{position:relative;height:40px;margin:3px 0;border-radius:7px;background:color-mix(in srgb,currentColor 5%,transparent)}
.dc-tl-playhead{position:absolute;top:0;bottom:0;z-index:4;width:2px;margin-left:-1px;background:#ef4444;pointer-events:none}
.dc-tl-ruler .dc-tl-playhead::before{content:"";position:absolute;top:0;left:-5px;border:6px solid transparent;border-top-color:#ef4444}
.dc-tl-drop{position:absolute;top:-2px;bottom:-2px;z-index:5;width:3px;margin-left:-1px;border-radius:2px;background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-tl-empty{padding:8px 12px;font-size:12px;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-clip{position:absolute;top:4px;display:flex;align-items:center;height:32px;padding:0 9px;overflow:hidden;border:1.5px solid transparent;border-radius:6px;background-color:#247bbf;background-repeat:repeat-x;background-size:auto 100%;box-shadow:0 1px 2px rgba(0,0,0,.18);color:#fff;font-size:11px;cursor:grab;user-select:none}
.dc-clip::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.4));pointer-events:none}
.dc-clip-video{background-color:#247bbf}
.dc-clip-subtitles{background-color:#059669}
.dc-clip-overlays{background-color:#7c3aed}
.dc-clip-audio{background-color:#d97706}
.dc-clip.selected{border-color:#fbbf24;box-shadow:0 0 0 2px rgba(251,191,36,.35)}
.dc-clip.dragging{opacity:.85;cursor:grabbing;z-index:6}
.dc-clip-label{position:relative;z-index:1;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 2px rgba(0,0,0,.6)}
.dc-clip-handle{position:absolute;top:0;bottom:0;z-index:2;width:8px;background:transparent}
.dc-clip-handle-l{left:0}
.dc-clip-handle-r{right:0}
.dc-clip:hover .dc-clip-handle,.dc-clip.selected .dc-clip-handle{background:rgba(255,255,255,.35)}
.dc-clip-fade{position:absolute;left:0;top:0;bottom:0;width:14px;background:linear-gradient(90deg,rgba(255,255,255,.55),transparent);pointer-events:none}
.dc-inspector{display:flex;flex-direction:column;gap:8px;flex:none;max-height:230px;padding:10px;overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-layer-1,#f6f7f9)}
.dc-inspector-head{display:flex;align-items:center;gap:6px}

.dc-assets{display:flex;height:100%;min-height:0}
.dc-assets-main{flex:1;min-width:0;padding:12px}
.dc-asset-panel{display:flex;flex-direction:column;gap:10px;width:340px;flex:none;padding:12px;border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-asset-preview{overflow:hidden;border-radius:9px;background:#0b0f17}
.dc-asset-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
.dc-asset-card{overflow:hidden;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-base,#fff);cursor:pointer;transition:border-color .15s,box-shadow .15s}
.dc-asset-card:hover{box-shadow:0 6px 18px rgba(0,0,0,.07)}
.dc-asset-card.selected{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-asset-thumb{position:relative}
.dc-asset-kind,.dc-asset-role{position:absolute;bottom:5px;padding:1px 5px;border-radius:5px;background:rgba(0,0,0,.62);color:#fff;font-size:10px}
.dc-asset-kind{right:5px}
.dc-asset-role{left:5px}
.dc-asset-body{display:flex;flex-direction:column;gap:3px;padding:7px 8px 8px}
.dc-asset-actions{display:flex;align-items:center;gap:2px;margin-top:3px}
.dc-asset-mini{width:72px;height:42px;flex:none;overflow:hidden;border-radius:6px;background:#0b0f17;cursor:pointer}
.dc-dropzone{display:flex;flex-direction:column;align-items:center;gap:6px;padding:16px;border:1.5px dashed var(--dsw-alias-border-l2,rgba(128,128,128,.45));border-radius:10px;color:var(--dsw-alias-label-secondary,#6e7781);cursor:pointer;transition:border-color .15s,background .15s}
.dc-dropzone:hover{border-color:var(--dsw-alias-brand-primary,#247bbf);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 6%,transparent)}
.dc-dropzone.busy{opacity:.7}

.dc-rail{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;padding:10px}
.dc-rail-confirms{display:flex;flex-direction:column;gap:8px;flex:none;max-height:42%}
.dc-rail-body{display:flex;flex-direction:column;flex:1;min-height:0}
.dc-agent{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0}
.dc-agent-head{display:flex;align-items:center;gap:6px}
.dc-agent-feed{display:flex;flex-direction:column;gap:8px;flex:1;min-height:0;padding-right:2px}
.dc-agent-welcome{display:flex;flex-direction:column;gap:6px}
.dc-quick-prompt{padding:7px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.22));border-radius:9px;background:var(--dsw-alias-bg-layer-1,#f6f7f9);color:inherit;font-size:12px;text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
.dc-quick-prompt:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 50%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 7%,transparent)}
.dc-agent-live{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px dashed color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 45%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 5%,transparent)}
.dc-agent-input{position:relative}
.dc-bubble{max-width:94%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));border-radius:11px;background:var(--dsw-alias-bg-layer-1,#f4f6f8);font-size:12.5px;white-space:pre-wrap;word-break:break-word}
.dc-bubble-user{align-self:flex-end;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 28%,transparent)}
.dc-bubble-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 50%,transparent)}
.dc-caret{display:inline-block;width:6px;height:12px;margin-left:2px;background:currentColor;vertical-align:-1px;animation:dc-blink 1s steps(2) infinite}
@keyframes dc-blink{0%{opacity:1}100%{opacity:0}}
.dc-mention-menu{position:absolute;left:0;right:0;bottom:100%;z-index:30;max-height:220px;margin-bottom:6px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));border-radius:9px;background:var(--dsw-alias-bg-overlay,#fff);box-shadow:0 10px 26px rgba(0,0,0,.16)}
.dc-mention-item{padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.1));font-size:12px;cursor:pointer}
.dc-mention-item:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-tray{display:flex;flex-direction:column;gap:8px;min-height:0}
.dc-review-card{display:flex;flex-direction:column;gap:4px;padding:9px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-base,#fff)}
.dc-review-card.resolved{opacity:.66}
.dc-review-media{margin-top:4px}
.dc-diff-pre{max-height:150px;margin:0;padding:7px 9px;overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));border-radius:7px;background:color-mix(in srgb,currentColor 6%,transparent);font-family:inherit;font-size:11px;line-height:1.5;white-space:pre-wrap;word-break:break-word}
.dc-diff-after{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 45%,transparent)}
.dc-confirm-card{display:flex;flex-direction:column;gap:5px;padding:9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 55%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 9%,transparent)}
.dc-confirm-items{display:flex;flex-direction:column;gap:3px;max-height:110px;overflow:auto}
.dc-confirm-item{display:flex;align-items:center;gap:6px}
.dc-tasks{display:flex;flex-direction:column;gap:8px;min-height:0}

.dc-profile-card{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:9px;background:var(--dsw-alias-bg-base,#fff)}
.dc-table-wrap{overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:9px}
.dc-table{width:100%;border-collapse:collapse;font-size:11.5px}
.dc-table th,.dc-table td{padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.14));text-align:left;vertical-align:top;white-space:nowrap}
.dc-table th{position:sticky;top:0;z-index:1;background:var(--dsw-alias-bg-layer-2,#eef0f4);font-weight:600}
.dc-shortcuts{display:flex;flex-direction:column;gap:4px}
.dc-shortcut-row{display:flex;align-items:center;justify-content:space-between;padding:5px 2px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}

.dc-final{display:flex;height:100%;min-height:0}
.dc-final-main{display:flex;flex-direction:column;flex:1;min-width:0;padding:14px}
.dc-final-video{width:100%;max-height:64vh;border-radius:10px;background:#000}
.dc-final-waiting{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;flex:1;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-final-list{width:320px;flex:none;padding:12px;border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-final-item{display:flex;align-items:center;gap:8px;padding:8px;border:1px solid transparent;border-radius:9px;cursor:pointer}
.dc-final-item:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.dc-final-item.active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 35%,transparent)}

@media (max-width:980px){
  .dc-bp-body{grid-template-columns:1fr}
  .dc-bp-left,.dc-bp-right{border:none}
  .dc-assets,.dc-final{flex-direction:column}
  .dc-asset-panel,.dc-final-list{width:auto;max-height:45%;border-left:none;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
  .dc-ws-rail{width:min(380px,92vw)}
  .dc-form-grid{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){
  .dc-app *{animation-duration:.01ms!important;transition-duration:.01ms!important}
}
`

// ---- 15-icons.js ----
    // ---- icons (original stroke geometry, 24x24) ------------------------------
    const ICON_PATHS = {
      play: 'M8 5.5v13l11-6.5-11-6.5z',
      pause: 'M9 5v14M15 5v14',
      stop: 'M6.5 6.5h11v11h-11z',
      plus: 'M12 5v14M5 12h14',
      minus: 'M5 12h14',
      trash: 'M4.5 7h15M9.5 7V5.5h5V7M7 7l.8 11.5h8.4L17 7',
      scissors: 'M6.5 6.5l11 11M17.5 6.5l-11 11M6 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 14.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      undo: 'M9 7L4.5 11.5 9 16M4.5 11.5H14a5 5 0 0 1 0 10h-3',
      redo: 'M15 7l4.5 4.5L15 16M19.5 11.5H10a5 5 0 0 0 0 10h3',
      film: 'M4.5 5h15v14h-15zM8 5v14M16 5v14M4.5 9.5h3.5M4.5 14.5h3.5M16 9.5h3.5M16 14.5h3.5',
      image: 'M4.5 5.5h15v13h-15zM4.5 15l4.5-4.5 4 4 3-3 3.5 3.5M9 9.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
      mic: 'M12 4.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V7A2.5 2.5 0 0 0 12 4.5zM6 11.5a6 6 0 0 0 12 0M12 17.5v3',
      music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
      type: 'M5 6.5V5h14v1.5M12 5v14M9 19h6',
      sparkles: 'M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4zM18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z',
      settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18',
      download: 'M12 4.5v10M7.5 10.5L12 15l4.5-4.5M5 19h14',
      upload: 'M12 15V5M7.5 9.5L12 5l4.5 4.5M5 19h14',
      folder: 'M4.5 7.5h5.5l2 2.5h7.5v8.5h-15z',
      link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
      search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5L20 20',
      check: 'M5 12.5l4.5 4.5L19 7.5',
      x: 'M6 6l12 12M18 6L6 18',
      chevronDown: 'M6.5 9.5L12 15l5.5-5.5',
      chevronRight: 'M9.5 6.5L15 12l-5.5 5.5',
      chevronLeft: 'M14.5 6.5L9 12l5.5 5.5',
      more: 'M6 12h.01M12 12h.01M18 12h.01',
      eye: 'M3.5 12S7 6 12 6s8.5 6 8.5 6-3.5 6-8.5 6-8.5-6-8.5-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
      refresh: 'M19 12a7 7 0 1 1-2.2-5.1M19 5v4h-4',
      arrowLeft: 'M19 12H5M10.5 6.5L5 12l5.5 5.5',
      arrowRight: 'M5 12h14M13.5 6.5L19 12l-5.5 5.5',
      layers: 'M12 4l8 4.5-8 4.5-8-4.5L12 4zM4 12.5l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5',
      grid: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z',
      list: 'M8 6.5h11M8 12h11M8 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
      clock: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM12 8v4.5l3 1.5',
      alert: 'M12 4.5l8.5 15h-17l8.5-15zM12 10v4M12 16.5h.01',
      lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v8.5h-13z',
      unlock: 'M7 11V8a5 5 0 0 1 9.5-2M5.5 11h13v8.5h-13z',
      send: 'M4.5 12l15.5-7-4 15-3.5-6.5L4.5 12zM12.5 13.5L20 5',
      at: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM15.5 8.5v4.5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8',
      message: 'M5 6h14v10H9.5L5.5 19v-3H5z',
      history: 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 5v4h4M12 8v4.5l3 1.5',
      zoomIn: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5L20 20M11 8.5v5M8.5 11h5',
      zoomOut: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5L20 20M8.5 11h5',
      volume: 'M4.5 9.5h3.5l4.5-4v13l-4.5-4H4.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
      volumeMute: 'M4.5 9.5h3.5l4.5-4v13l-4.5-4H4.5zM16 9.5l4.5 5M20.5 9.5L16 14.5',
      maximize: 'M5 9.5V5h4.5M14.5 5H19v4.5M19 14.5V19h-4.5M9.5 19H5v-4.5',
      external: 'M14 5h5v5M19 5l-8 8M10 6.5H5.5v12h12V14',
      copy: 'M8.5 8.5h10v10h-10zM5.5 15.5V5.5h10',
      edit: 'M4.5 19.5l1-4 10-10 3 3-10 10-4 1zM13.5 7.5l3 3',
      book: 'M5 5.5h6.5a2 2 0 0 1 2 2V19a2 2 0 0 0-2-2H5zM19 5.5h-3.5a2 2 0 0 0-2 2V19a2 2 0 0 1 2-2H19z',
      users: 'M9 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19a6 6 0 0 1 12 0M16 4.5a3 3 0 0 1 0 6M18 19a6 6 0 0 0-3-5.2',
      map: 'M9 5L4 7v12l5-2 6 2 5-2V5l-5 2-6-2zM9 5v12M15 7v12',
      target: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
      info: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM12 11v5M12 8h.01',
      help: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .8-1 1.7M12 16.5h.01',
      star: 'M12 4.5l2.3 4.7 5.2.7-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4.5 9.9l5.2-.7L12 4.5z',
      save: 'M5.5 5.5h10l3 3v10h-13zM8 5.5v4.5h6V5.5M8 18.5v-5h8v5',
      skipStart: 'M6 5.5v13M18 5.5v13l-9-6.5 9-6.5z',
      skipEnd: 'M18 5.5v13M6 5.5v13l9-6.5-9-6.5z',
      magnet: 'M6 5v7a6 6 0 0 0 12 0V5M6 8.5h3.5M14.5 8.5H18',
      waveform: 'M4 12h2M8 8v8M12 5v14M16 9v6M20 12h-2',
      pin: 'M12 4.5a5 5 0 0 0-5 5c0 3.5 5 10 5 10s5-6.5 5-10a5 5 0 0 0-5-5zM12 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
      sidebar: 'M4.5 5.5h15v13h-15zM9 5.5v13',
    }
    const FILLED_ICONS = new Set(['play', 'stop'])

    function Icon({ name, size = 16, strokeWidth = 1.7, className, style }) {
      const d = ICON_PATHS[name] || ICON_PATHS.info
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', className, style, 'aria-hidden': true,
      }, h('path', { d, fill: FILLED_ICONS.has(name) ? 'currentColor' : 'none' }))
    }

    function Spinner({ size = 14 }) {
      return h('span', { className: 'dc-spin', style: { width: size, height: size } })
    }

// ---- 20-primitives.js ----
    // ---- primitives -----------------------------------------------------------
    function Button({ children, variant = 'default', size = 'md', icon, iconRight, onClick, disabled, title, type = 'button', className, style, active, loading, ...rest }) {
      const iconSize = size === 'sm' ? 13 : size === 'lg' ? 17 : 15
      return h('button', {
        type, title, disabled: disabled || loading, onClick,
        className: cls('dc-btn', `dc-btn-${variant}`, `dc-btn-${size}`, active && 'dc-btn-active', className),
        style, ...rest,
      },
        loading ? h(Spinner, { size: iconSize }) : (icon ? h(Icon, { name: icon, size: iconSize }) : null),
        children ? h('span', { className: 'dc-btn-label' }, children) : null,
        iconRight ? h(Icon, { name: iconRight, size: 13 }) : null)
    }

    function IconButton({ icon, title, onClick, disabled, active, size = 'md', className }) {
      return h(Button, { icon, title, onClick, disabled, active, size, className: cls('dc-btn-icon', className), 'aria-label': title })
    }

    function Segmented({ options, value, onChange, size = 'md' }) {
      return h('div', { className: cls('dc-seg', size === 'sm' && 'dc-seg-sm'), role: 'tablist' },
        options.map(opt => h('button', {
          key: opt.value, type: 'button', role: 'tab', 'aria-selected': value === opt.value,
          className: cls(value === opt.value && 'active'), disabled: opt.disabled,
          onClick: () => onChange(opt.value),
        }, opt.icon ? h(Icon, { name: opt.icon, size: 13 }) : null, opt.label)))
    }

    function Switch({ checked, onChange, label, disabled }) {
      return h('button', {
        type: 'button', role: 'switch', 'aria-checked': Boolean(checked), 'aria-label': label, title: label, disabled,
        className: 'dc-switch', onClick: () => onChange(!checked),
      })
    }

    function Pill({ tone, children, title, onClick }) {
      return h(onClick ? 'button' : 'span', {
        className: cls('dc-pill', tone && `dc-pill-${tone}`), title, onClick, type: onClick ? 'button' : undefined,
      }, children)
    }

    function ProgressBar({ value, indeterminate }) {
      return h('div', { className: cls('dc-bar', indeterminate && 'dc-bar-indeterminate'), role: 'progressbar', 'aria-valuenow': indeterminate ? undefined : Math.round(value || 0) },
        h('div', { style: indeterminate ? undefined : { width: `${clamp(value || 0, 0, 100)}%` } }))
    }

    function ReadinessRing({ value, size = 18 }) {
      const r = (size - 3) / 2
      const c = 2 * Math.PI * r
      const pct = clamp(value || 0, 0, 1)
      return h('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, className: 'dc-ring', 'aria-hidden': true },
        h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'currentColor', strokeOpacity: 0.18, strokeWidth: 2.4 }),
        h('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeDasharray: `${c * pct} ${c}`, transform: `rotate(-90 ${size / 2} ${size / 2})` }))
    }

    function EmptyState({ icon = 'layers', title, description, action }) {
      return h('div', { className: 'dc-empty' },
        h('div', { className: 'dc-empty-icon' }, h(Icon, { name: icon, size: 22 })),
        h('div', { className: 'dc-bold' }, title),
        description ? h('div', { className: 'dc-small dc-muted', style: { maxWidth: 420, textAlign: 'center' } }, description) : null,
        action ? h('div', { style: { marginTop: 6 } }, action) : null)
    }

    function Skeleton({ lines = 3, height = 12 }) {
      return h('div', { className: 'dc-skeleton' },
        Array.from({ length: lines }, (_, i) => h('div', { key: i, className: 'dc-skeleton-line', style: { height, width: `${100 - i * 12}%` } })))
    }

    function Field({ label, hint, children }) {
      return h('label', { className: 'dc-field' },
        h('span', { className: 'dc-field-label' }, label, hint ? h('span', { className: 'dc-muted' }, ` · ${hint}`) : null),
        children)
    }

    /** Commits on blur or Enter so typing never triggers server writes mid-keystroke. */
    function CommitInput({ value, onCommit, type = 'text', className, style, placeholder, min, max, step, disabled, multiline, rows = 3 }) {
      const [text, setText] = useState(value === undefined || value === null ? '' : String(value))
      const [focused, setFocused] = useState(false)
      useEffect(() => { if (!focused) setText(value === undefined || value === null ? '' : String(value)) }, [value, focused])
      const commit = () => {
        let next = text
        if (type === 'number') {
          if (text.trim() === '') { setText(String(value ?? '')); return }
          const n = Number(text)
          if (!Number.isFinite(n)) { setText(String(value ?? '')); return }
          next = Math.round(clamp(n, min === undefined ? -Infinity : min, max === undefined ? Infinity : max) * 1000) / 1000
        }
        if (String(next) !== String(value ?? '')) onCommit(next)
      }
      const common = {
        className: cls(multiline ? 'dc-textarea' : 'dc-input', className), style, placeholder, disabled, value: text,
        onChange: (e) => setText(e.target.value),
        onFocus: () => setFocused(true),
        onBlur: () => { setFocused(false); commit() },
        onKeyDown: (e) => {
          if (e.key === 'Enter' && !multiline) { e.currentTarget.blur() }
          if (e.key === 'Escape') { setText(String(value ?? '')); e.currentTarget.blur() }
        },
      }
      return multiline
        ? h('textarea', { ...common, rows })
        : h('input', { ...common, type, min, max, step })
    }

    function Modal({ title, subtitle, onClose, children, footer, width = 760, className }) {
      useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      return h('div', { className: 'dc-mask', onMouseDown: (e) => { if (e.target === e.currentTarget) onClose?.() } },
        h('div', { className: cls('dc-modal', className), style: { width: `min(${width}px, 96%)` }, role: 'dialog', 'aria-modal': true },
          h('div', { className: 'dc-modal-head' },
            h('div', { className: 'dc-col', style: { gap: 2 } },
              h('div', { className: 'dc-bold', style: { fontSize: 14 } }, title),
              subtitle ? h('div', { className: 'dc-small dc-muted' }, subtitle) : null),
            h(IconButton, { icon: 'x', title: 'Close', onClick: onClose, size: 'sm' })),
          h('div', { className: 'dc-modal-body dc-scroll' }, children),
          footer ? h('div', { className: 'dc-modal-foot' }, footer) : null))
    }

    function Menu({ items, trigger, align = 'right', title }) {
      const [open, setOpen] = useState(false)
      const wrapRef = useRef(null)
      useEffect(() => {
        if (!open) return undefined
        const onDoc = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
        document.addEventListener('mousedown', onDoc)
        return () => document.removeEventListener('mousedown', onDoc)
      }, [open])
      return h('div', { className: 'dc-menu-wrap', ref: wrapRef },
        h('button', {
          type: 'button', className: 'dc-btn dc-btn-ghost dc-btn-icon', title, 'aria-haspopup': 'menu', 'aria-expanded': open,
          onClick: () => setOpen(!open),
        }, trigger || h(Icon, { name: 'more' })),
        open ? h('div', { className: cls('dc-menu', align === 'left' ? 'dc-menu-left' : 'dc-menu-right'), role: 'menu' },
          items.map((item, i) => {
            if (item.divider) return h('div', { key: i, className: 'dc-menu-divider' })
            return h('button', {
              key: i, type: 'button', role: 'menuitem', disabled: item.disabled,
              className: cls('dc-menu-item', item.danger && 'dc-menu-danger'),
              onClick: () => { setOpen(false); item.onClick?.() },
            }, item.icon ? h(Icon, { name: item.icon, size: 14 }) : null, h('span', null, item.label))
          })) : null)
    }

    function Tabs({ tabs, value, onChange }) {
      return h('div', { className: 'dc-tabs', role: 'tablist' },
        tabs.map(tab => h('button', {
          key: tab.value, type: 'button', role: 'tab', 'aria-selected': value === tab.value,
          className: cls('dc-tab', value === tab.value && 'dc-tab-active'),
          onClick: () => onChange(tab.value),
        }, tab.icon ? h(Icon, { name: tab.icon, size: 13 }) : null, h('span', null, tab.label),
          tab.badge ? h('span', { className: cls('dc-tab-badge', tab.badgeTone && `dc-tab-badge-${tab.badgeTone}`) }, tab.badge) : null)))
    }

    function ToastHost() {
      const items = useStore(toastStore, s => s.items)
      if (!items.length) return null
      return h('div', { className: 'dc-toasts', role: 'status', 'aria-live': 'polite' },
        items.map(item => h('div', { key: item.id, className: cls('dc-toast', `dc-toast-${item.tone}`) },
          h(Icon, { name: item.tone === 'error' ? 'alert' : item.tone === 'success' ? 'check' : 'info', size: 14 }),
          h('span', null, item.text))))
    }

    function MediaView({ asset, height, contain = true, autoPlay = false }) {
      const style = { width: '100%', height: height || '100%', objectFit: contain ? 'contain' : 'cover', background: '#0b0f17', display: 'block' }
      if (!asset) return h('div', { className: 'dc-media-placeholder', style: { height: height || '100%' } }, h(Icon, { name: 'film', size: 22 }))
      if (asset.kind === 'video') {
        return h('video', { src: asset.url, poster: asset.thumbnailUrl || undefined, muted: true, loop: true, playsInline: true, autoPlay, style, onMouseEnter: (e) => { e.currentTarget.play().catch(() => {}) }, onMouseLeave: (e) => e.currentTarget.pause() })
      }
      if (asset.kind === 'image') return h('img', { src: asset.url, alt: asset.name || '', style, loading: 'lazy' })
      if (asset.kind === 'audio') return h('div', { className: 'dc-media-placeholder', style: { height: height || '100%' } }, h(Icon, { name: 'music', size: 22 }), h('span', { className: 'dc-small' }, asset.name))
      return h('div', { className: 'dc-media-placeholder', style: { height: height || '100%' } }, h(Icon, { name: 'folder', size: 22 }), h('span', { className: 'dc-small' }, asset.name))
    }

    function Lightbox({ asset, onClose, actions }) {
      if (!asset) return null
      return h(Modal, { title: asset.name, subtitle: `${asset.kind}${asset.durationSec ? ` · ${asset.durationSec.toFixed(1)}s` : ''}${asset.width ? ` · ${asset.width}×${asset.height}` : ''}`, onClose, width: 920, footer: actions },
        asset.kind === 'video'
          ? h('video', { src: asset.url, controls: true, autoPlay: true, style: { width: '100%', maxHeight: '64vh', background: '#000', borderRadius: 8 } })
          : asset.kind === 'audio'
            ? h('audio', { src: asset.url, controls: true, style: { width: '100%' } })
            : h('img', { src: asset.url, alt: asset.name, style: { width: '100%', maxHeight: '64vh', objectFit: 'contain', background: '#0b0f17', borderRadius: 8 } }))
    }

// ---- 30-home.js ----
    // ---- home -----------------------------------------------------------------
    const KIND_LABELS = { short_drama: '短剧', edit: '剪辑', general: '通用' }
    const kindLabel = (t, kind) => t('kind.' + kind, KIND_LABELS[kind] || kind)

    function ModelBadges({ health, onClick }) {
      const order = ['llm', 'image', 'video', 'vlm', 'asr', 'tts']
      const models = (health && health.models) || {}
      return h('div', {
        className: 'dc-badges', onClick, role: onClick ? 'button' : undefined, tabIndex: onClick ? 0 : undefined,
        title: '模型与能力状态（点击打开模型配置）',
      }, order.map(key => {
        const m = models[key] || {}
        const optional = key === 'asr' || key === 'tts'
        const tone = m.configured ? 'ok' : (optional ? 'idle' : 'missing')
        return h('span', { key, className: cls('dc-badge', `dc-badge-${tone}`), title: m.detail || '' },
          h('span', { className: 'dc-badge-dot' }), key.toUpperCase())
      }))
    }

    function ProjectCard({ project: p, t, onOpen, onPreview, onDuplicate, onDelete, onExport }) {
      const [confirming, setConfirming] = useState(false)
      const progress = p.shotCount ? Math.round((p.videoReadyCount / p.shotCount) * 100) : 0
      const isVideoCover = Boolean(p.thumbnailUrl) && /\.mp4(\?|$)/.test(p.thumbnailUrl)
      const cover = !p.thumbnailUrl
        ? h('div', { className: 'dc-project-cover-fallback' }, h(Icon, { name: p.kind === 'edit' ? 'scissors' : 'film', size: 26 }))
        : isVideoCover
          ? h('video', { src: p.thumbnailUrl, muted: true, loop: true, playsInline: true, onMouseEnter: e => e.currentTarget.play().catch(() => {}), onMouseLeave: e => e.currentTarget.pause() })
          : h('img', { src: p.thumbnailUrl, alt: p.title, loading: 'lazy' })
      return h('div', { className: 'dc-project-card' },
        h('div', { className: 'dc-project-cover', onClick: () => onOpen(p.id) },
          cover,
          h('div', { className: 'dc-project-cover-badges' },
            h(Pill, { tone: p.kind === 'short_drama' && !p.scriptConfirmed ? 'amber' : 'neutral' },
              p.kind === 'short_drama' && !p.scriptConfirmed ? t('stage.pending', '剧本待确认') : kindLabel(t, p.kind)),
            p.hasRendered ? h(Pill, { tone: 'green' }, t('nav.final', '成片')) : null),
          p.shotCount ? h('div', { className: 'dc-project-progress' }, h(ProgressBar, { value: progress })) : null),
        h('div', { className: 'dc-project-body' },
          h('div', { className: 'dc-bold dc-ellipsis', title: p.title }, p.title),
          h('div', { className: 'dc-small dc-muted' }, `${p.ratio} · ${p.resolution} · ${p.shotCount} 镜（成片 ${p.videoReadyCount}）· 资产 ${p.assetCount}`),
          h('div', { className: 'dc-tiny dc-muted' }, `更新于 ${fmtDate(p.updatedAt)}${p.pendingReviews ? ` · ${p.pendingReviews} 项待审阅` : ''}`),
          h('div', { className: 'dc-row dc-wrap', style: { marginTop: 8 } },
            h(Button, { size: 'sm', variant: 'primary', icon: 'arrowRight', onClick: () => onOpen(p.id) }, t('home.open', '打开工作台')),
            p.hasRendered ? h(Button, { size: 'sm', icon: 'eye', onClick: () => onPreview(p) }, t('home.preview', '预览成片')) : null,
            h(Menu, {
              title: t('nav.more', '更多'),
              items: [
                { label: t('home.duplicate', '复制'), icon: 'copy', onClick: () => onDuplicate(p.id) },
                { label: t('agent.export', '导出工程包'), icon: 'download', onClick: () => onExport(p.id) },
                { divider: true },
                {
                  label: confirming ? t('home.confirmDelete', '确认删除？') : t('home.delete', '删除'), icon: 'trash', danger: true,
                  onClick: () => {
                    if (confirming) { onDelete(p.id); setConfirming(false); return }
                    setConfirming(true)
                    setTimeout(() => setConfirming(false), 3500)
                  },
                },
              ],
            }))))
    }

    function HomeView({ t, health, onOpenProject, onOpenModelConfig }) {
      const [projects, setProjects] = useState([])
      const [templates, setTemplates] = useState([])
      const [goal, setGoal] = useState('')
      const [title, setTitle] = useState('')
      const [kind, setKind] = useState('short_drama')
      const [ratio, setRatio] = useState('16:9')
      const [resolution, setResolution] = useState('720p')
      const [style, setStyle] = useState('')
      const [templateId, setTemplateId] = useState('')
      const [scriptFirst, setScriptFirst] = useState(true)
      const [files, setFiles] = useState([])
      const [paths, setPaths] = useState([])
      const [urls, setUrls] = useState([])
      const [pathDraft, setPathDraft] = useState('')
      const [urlDraft, setUrlDraft] = useState('')
      const [query, setQuery] = useState('')
      const [sort, setSort] = useState('updated')
      const [kindFilter, setKindFilter] = useState('')
      const [launching, setLaunching] = useState(false)
      const [preview, setPreview] = useState(null)
      const fileRef = useRef(null)
      const importRef = useRef(null)

      const loadProjects = useCallback(async () => {
        try {
          const r = await rpc('listProjects', { query, sort })
          setProjects(r.projects || [])
        } catch (e) { notify(e.message, 'error') }
      }, [query, sort])
      useEffect(() => { loadProjects() }, [loadProjects])
      useEffect(() => { rpc('listTemplates').then(r => setTemplates(r.templates || [])).catch(() => {}) }, [])
      useEffect(() => { setScriptFirst(kind === 'short_drama') }, [kind])

      const applyTemplate = (tpl) => {
        setTemplateId(tpl.id)
        setKind(tpl.kind || 'short_drama')
        setRatio(tpl.ratio || '16:9')
        setResolution(tpl.resolution || '720p')
        setStyle(tpl.style || '')
        setGoal(tpl.scriptSeed || '')
      }

      const launch = async () => {
        if (launching) return
        setLaunching(true)
        try {
          const created = await rpc('createProject', {
            title: title || undefined, goal, kind, ratio, resolution, style,
            templateId: templateId || undefined, requireScriptConfirmation: scriptFirst,
          })
          const projectId = created.project.id
          for (const file of files) await uploadAssetFile(projectId, file)
          for (const p of paths) await rpc('importAssetFromPath', { projectId, filePath: p }).catch(e => notify(`路径导入失败：${e.message}`, 'error'))
          for (const u of urls) await rpc('importAssetFromUrl', { projectId, url: u }).catch(e => notify(`链接导入失败：${e.message}`, 'error'))
          onOpenProject(projectId, { goal, kind, templateId, hasMaterial: files.length + paths.length + urls.length > 0 })
          setGoal(''); setTitle(''); setFiles([]); setPaths([]); setUrls([])
          loadProjects()
        } catch (e) {
          notify(e.message, 'error')
        } finally {
          setLaunching(false)
        }
      }

      const importProjectFile = async (file) => {
        try {
          const manifest = JSON.parse(await file.text())
          const res = await rpc('importProject', { manifest })
          await loadProjects()
          onOpenProject(res.project.id, {})
          notify('项目导入成功', 'success')
        } catch (e) { notify(`导入失败：${e.message}`, 'error') }
      }

      const attachments = [
        ...files.map((f, i) => ({ key: `f${i}`, label: f.name, hint: fmtBytes(f.size), remove: () => setFiles(files.filter((_, j) => j !== i)) })),
        ...paths.map((p, i) => ({ key: `p${i}`, label: p, hint: '本地路径', remove: () => setPaths(paths.filter((_, j) => j !== i)) })),
        ...urls.map((u, i) => ({ key: `u${i}`, label: u, hint: '链接', remove: () => setUrls(urls.filter((_, j) => j !== i)) })),
      ]
      const visibleProjects = kindFilter ? projects.filter(p => p.kind === kindFilter) : projects

      const renderComposer = () => h('div', { className: 'dc-composer' },
        h('div', { className: 'dc-row dc-wrap', style: { justifyContent: 'space-between' } },
          h(Segmented, {
            value: kind, onChange: setKind,
            options: KIND_KEYS.map(k => ({ value: k, label: kindLabel(t, k) })),
          }),
          h(ModelBadges, { health, onClick: onOpenModelConfig })),
        h('textarea', {
          className: 'dc-textarea dc-composer-goal', rows: 4, value: goal, placeholder: t('home.goal', '例如：做一个快节奏、强冲突、结局温暖的短剧；或把这些视频素材剪成 1 分钟精彩合集'),
          onChange: e => setGoal(e.target.value),
          onKeyDown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) launch() },
        }),
        attachments.length ? h('div', { className: 'dc-row dc-wrap' },
          attachments.map(a => h('span', { key: a.key, className: 'dc-chip', title: a.label },
            h(Icon, { name: a.key.startsWith('f') ? 'film' : a.key.startsWith('p') ? 'folder' : 'link', size: 13 }),
            h('span', { className: 'dc-ellipsis', style: { maxWidth: 220 } }, a.label),
            h('span', { className: 'dc-tiny dc-muted' }, a.hint),
            h('button', { type: 'button', className: 'dc-chip-x', title: '移除', onClick: a.remove }, '×')))) : null,
        h('div', { className: 'dc-row dc-wrap' },
          h(Button, { size: 'sm', icon: 'upload', onClick: () => fileRef.current && fileRef.current.click() }, t('home.upload', '上传文件')),
          h('input', { ref: fileRef, type: 'file', multiple: true, style: { display: 'none' }, onChange: (e) => { setFiles([...files, ...Array.from(e.target.files || [])]); e.target.value = '' } }),
          h('div', { className: 'dc-inline-input' },
            h(Icon, { name: 'folder', size: 13 }),
            h('input', { className: 'dc-input dc-input-sm', value: pathDraft, placeholder: t('home.path', '本地路径'), onChange: e => setPathDraft(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && pathDraft.trim()) { setPaths([...paths, pathDraft.trim()]); setPathDraft('') } } }),
            h(Button, { size: 'sm', variant: 'ghost', icon: 'plus', disabled: !pathDraft.trim(), onClick: () => { setPaths([...paths, pathDraft.trim()]); setPathDraft('') } })),
          h('div', { className: 'dc-inline-input' },
            h(Icon, { name: 'link', size: 13 }),
            h('input', { className: 'dc-input dc-input-sm', value: urlDraft, placeholder: t('home.url', '链接'), onChange: e => setUrlDraft(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && urlDraft.trim()) { setUrls([...urls, urlDraft.trim()]); setUrlDraft('') } } }),
            h(Button, { size: 'sm', variant: 'ghost', icon: 'plus', disabled: !urlDraft.trim(), onClick: () => { setUrls([...urls, urlDraft.trim()]); setUrlDraft('') } }))),
        h('div', { className: 'dc-row dc-wrap', style: { gap: 14 } },
          h('div', { className: 'dc-row' }, h('span', { className: 'dc-small dc-muted' }, '画幅'),
            h(Segmented, { size: 'sm', value: ratio, onChange: setRatio, options: RATIO_KEYS.map(r => ({ value: r, label: r })) })),
          h('div', { className: 'dc-row' }, h('span', { className: 'dc-small dc-muted' }, '分辨率'),
            h(Segmented, { size: 'sm', value: resolution, onChange: setResolution, options: RESOLUTION_KEYS.map(r => ({ value: r, label: r })) })),
          h('input', { className: 'dc-input', style: { flex: 1, minWidth: 160 }, value: style, placeholder: t('home.style', '视觉风格（可选）'), onChange: e => setStyle(e.target.value) })),
        h('div', { className: 'dc-row dc-wrap', style: { justifyContent: 'space-between' } },
          kind === 'short_drama'
            ? h('label', { className: 'dc-row dc-small', style: { cursor: 'pointer' } },
              h('input', { type: 'checkbox', checked: scriptFirst, onChange: e => setScriptFirst(e.target.checked) }),
              t('home.scriptFirst', '先写剧本，确认后再生成图片／视频'))
            : h('span', { className: 'dc-small dc-muted' }, '全流程制作：导入素材后直接进入理解与剪辑'),
          h('div', { className: 'dc-row' },
            h('input', { className: 'dc-input', style: { width: 170 }, value: title, placeholder: t('home.name', '项目名（可选）'), onChange: e => setTitle(e.target.value) }),
            h(Button, { variant: 'primary', size: 'lg', icon: 'sparkles', loading: launching, onClick: launch }, launching ? t('home.launching', '创建中…') : t('home.launch', '启动 Agent')))))

      const renderTemplates = () => h('section', { className: 'dc-section' },
        h('div', { className: 'dc-section-head' },
          h('div', { className: 'dc-section-title' }, t('home.templates', '创作模板')),
          h('span', { className: 'dc-small dc-muted' }, '点击套用，再按需要修改目标')),
        h('div', { className: 'dc-template-grid' },
          templates.slice(0, 5).map(tpl => h('button', {
            key: tpl.id, type: 'button', className: cls('dc-template-card', templateId === tpl.id && 'active'), onClick: () => applyTemplate(tpl),
          },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
              h('span', { className: 'dc-bold' }, tpl.name),
              h(Pill, null, `${tpl.ratio} · ${kindLabel(t, tpl.kind)}`)),
            h('div', { className: 'dc-small dc-muted dc-clamp3' }, tpl.description),
            tpl.durationTargetSec ? h('div', { className: 'dc-tiny dc-muted' }, `约 ${tpl.durationTargetSec}s · ${tpl.resolution}`) : null))))

      const renderProjects = () => h('section', { className: 'dc-section' },
        h('div', { className: 'dc-section-head' },
          h('div', { className: 'dc-section-title' }, `${t('home.projects', '我的项目')}（${visibleProjects.length}）`),
          h('div', { className: 'dc-row dc-wrap' },
            h(Segmented, { size: 'sm', value: kindFilter, onChange: setKindFilter, options: [{ value: '', label: '全部' }, ...KIND_KEYS.map(k => ({ value: k, label: kindLabel(t, k) }))] }),
            h('div', { className: 'dc-inline-input' }, h(Icon, { name: 'search', size: 13 }),
              h('input', { className: 'dc-input dc-input-sm', style: { width: 170 }, value: query, placeholder: t('home.search', '搜索项目…'), onChange: e => setQuery(e.target.value) })),
            h('select', { className: 'dc-select', style: { width: 132, height: 25, padding: '0 6px', fontSize: 11.5 }, value: sort, onChange: e => setSort(e.target.value) },
              h('option', { value: 'updated' }, t('home.sortUpdated', '按更新时间')),
              h('option', { value: 'created' }, t('home.sortCreated', '按创建时间')),
              h('option', { value: 'title' }, t('home.sortTitle', '按名称'))))),
        visibleProjects.length
          ? h('div', { className: 'dc-project-grid' },
            visibleProjects.map(p => h(ProjectCard, {
              key: p.id, project: p, t,
              onOpen: (id) => onOpenProject(id, {}),
              onPreview: (proj) => setPreview(proj),
              onDuplicate: async (id) => { try { await rpc('duplicateProject', { projectId: id }); loadProjects() } catch (e) { notify(e.message, 'error') } },
              onDelete: async (id) => { try { await rpc('deleteProject', { projectId: id }); loadProjects(); notify('项目已删除') } catch (e) { notify(e.message, 'error') } },
              onExport: async (id) => { try { const r = await rpc('exportProject', { projectId: id }); window.open(r.url, '_blank') } catch (e) { notify(e.message, 'error') } },
            })))
          : h(EmptyState, { icon: 'film', title: t('home.empty', '还没有项目'), description: '在上方输入一个想法或导入素材，点击「启动 Agent」开始第一个创作。' }))

      return h('div', { className: 'dc-scroll dc-home' },
        h('div', { className: 'dc-hero' },
          h('div', { className: 'dc-hero-inner' },
            h('div', { className: 'dc-hero-title' }, t('home.title', 'Creator 视频创作')),
            h('div', { className: 'dc-hero-sub' }, t('home.subtitle', '提出目标、提供素材、把握方向 —— Agent 负责策划、生成、剪辑与合成，并在关键节点把决定权交还给你')),
            health && health.degraded ? h('div', { className: 'dc-banner dc-banner-warn' }, h(Icon, { name: 'alert', size: 15 }),
              h('span', null, `降级运行：缺少 ${(health.missing || []).join('、')}，本地媒体处理与成片合成不可用。可在模型配置中指定 ffmpeg 路径。`)) : null,
            renderComposer())),
        h('div', { className: 'dc-home-body' },
          renderTemplates(),
          renderProjects()),
        h('input', { ref: importRef, type: 'file', accept: '.json', style: { display: 'none' }, onChange: (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importProjectFile(f) } }),
        preview ? h(Modal, {
          title: `${t('home.preview', '预览成片')} — ${preview.title}`, onClose: () => setPreview(null), width: 900,
          footer: h('a', { className: 'dc-btn dc-btn-primary', href: `${preview.latestRenderUrl}?download=1`, download: true }, t('agent.downloadMp4', '下载 MP4')),
        }, h('video', { src: preview.latestRenderUrl, controls: true, autoPlay: true, style: { width: '100%', maxHeight: '64vh', background: '#000', borderRadius: 8 } })) : null,
        h('div', { className: 'dc-home-corner' },
          h(Button, { size: 'sm', icon: 'upload', onClick: () => importRef.current && importRef.current.click() }, t('home.import', '导入工程包')),
          h(Button, { size: 'sm', icon: 'settings', onClick: onOpenModelConfig }, t('nav.modelConfig', '模型配置'))))
    }

// ---- 40-blueprint.js ----
    // ---- blueprint (script, anchors, work graph, source intelligence) ---------
    function StageControl({ data, t, onConfirm, onReturn, busy }) {
      const p = data.project
      if (!p.requireScriptConfirmation) {
        return h('div', { className: 'dc-stage dc-stage-open' },
          h(Icon, { name: 'unlock', size: 15 }),
          h('span', { className: 'dc-small' }, t('stage.open', '全流程制作')),
          h('span', { className: 'dc-tiny dc-muted' }, '图片与视频生成已开放'))
      }
      if (data.scriptAllowed) {
        return h('div', { className: 'dc-stage dc-stage-confirmed' },
          h(Icon, { name: 'check', size: 15 }),
          h('span', { className: 'dc-small' }, `${t('stage.confirmed', '剧本已确认')} v${p.confirmedScriptVersion}`),
          h(Button, { size: 'sm', variant: 'ghost', onClick: onReturn }, t('stage.back', '返回剧本阶段')))
      }
      return h('div', { className: 'dc-stage dc-stage-pending' },
        h(Icon, { name: 'lock', size: 15 }),
        h('div', { className: 'dc-col', style: { gap: 1, flex: 1 } },
          h('span', { className: 'dc-small dc-bold' }, `${t('stage.pending', '剧本待确认')} v${p.scriptVersion}`),
          h('span', { className: 'dc-tiny dc-muted' }, '确认前仅开放剧本与分镜说明编辑，图片/视频生成暂停')),
        h(Button, { size: 'sm', variant: 'warn', icon: 'check', loading: busy, onClick: onConfirm }, t('stage.confirm', '确认剧本并允许制作')))
    }

    function GuideChecklist({ data, health, t, onAction }) {
      const p = data.project
      const models = (health && health.models) || {}
      const hasEntities = p.script.characters.length + p.script.scenes.length > 0
      const allAnchored = hasEntities && p.script.characters.every(c => c.anchorAssetId) && p.script.scenes.every(s => s.anchorAssetId)
      const hasScript = Boolean(p.script.episodes.length || (p.script.scriptText || '').trim())
      const videosReady = p.storyboard.length > 0 && p.storyboard.every(s => s.videoAssetId)
      const steps = [
        { key: 'models', label: t('guide.models', '配置图片与视频模型'), done: Boolean(models.image && models.image.configured && models.video && models.video.configured) },
        { key: 'script', label: t('guide.script', '创作剧本'), done: hasScript },
        { key: 'confirm', label: t('guide.confirm', '确认剧本并允许制作'), done: data.scriptAllowed, hidden: !p.requireScriptConfirmation },
        { key: 'anchors', label: t('guide.anchors', '生成一致性锚点'), done: allAnchored, hidden: !hasEntities },
        { key: 'storyboard', label: t('guide.storyboard', '拆分分镜'), done: p.storyboard.length > 0 },
        { key: 'videos', label: t('guide.videos', '生成镜头视频'), done: videosReady },
        { key: 'render', label: t('guide.render', '合成成片'), done: (data.renders || []).length > 0 },
      ].filter(s => !s.hidden)
      const doneCount = steps.filter(s => s.done).length
      return h('div', { className: 'dc-card dc-guide' },
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          h('span', { className: 'dc-bold dc-small' }, t('guide.title', '制作向导')),
          h('span', { className: 'dc-tiny dc-muted' }, `${doneCount}/${steps.length}`)),
        h(ProgressBar, { value: steps.length ? (doneCount / steps.length) * 100 : 0 }),
        h('div', { className: 'dc-guide-steps' },
          steps.map(s => h('button', { key: s.key, type: 'button', className: cls('dc-guide-step', s.done && 'done'), onClick: () => onAction(s.key) },
            h('span', { className: 'dc-guide-check' }, s.done ? h(Icon, { name: 'check', size: 11 }) : null),
            h('span', null, s.label)))))
    }

    function EpisodeRail({ data, t, activeId, onSelect, onAdd, onDelete }) {
      const episodes = data.project.script.episodes
      return h('div', { className: 'dc-card dc-episodes' },
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          h('span', { className: 'dc-bold dc-small' }, `${t('script.episodes', '分集')}（${episodes.length}）`),
          h(IconButton, { icon: 'plus', title: t('script.addEpisode', '新增一集'), size: 'sm', onClick: onAdd })),
        episodes.length
          ? h('div', { className: 'dc-episode-list' },
            episodes.map((ep, i) => h('div', {
              key: ep.id || i, className: cls('dc-episode', ep.id === activeId && 'active'), onClick: () => onSelect(ep.id),
            },
              h('span', { className: 'dc-episode-index' }, String(i + 1).padStart(2, '0')),
              h('div', { className: 'dc-col', style: { gap: 0, flex: 1 } },
                h('span', { className: 'dc-small dc-bold dc-ellipsis' }, ep.title),
                h('span', { className: 'dc-tiny dc-muted dc-ellipsis' }, ep.summary || '（无梗概）')),
              h(IconButton, { icon: 'trash', title: '删除本集', size: 'sm', onClick: (e) => { e.stopPropagation(); onDelete(ep.id) } }))))
          : h('div', { className: 'dc-tiny dc-muted' }, '尚未分集。AI 生成剧本后会自动拆分。'))
    }

    function ScriptEditor({ data, t, refresh, onSelectionText, onGenerate }) {
      const p = data.project
      const s = p.script
      const [episodeId, setEpisodeId] = useState(() => (s.episodes[0] && s.episodes[0].id) || '')
      const [draft, setDraft] = useState(() => ({ logline: s.logline, synopsis: s.synopsis, episodes: s.episodes }))
      const dirtyRef = useRef(false)
      const fileRef = useRef(null)

      useEffect(() => {
        if (!dirtyRef.current) setDraft({ logline: s.logline, synopsis: s.synopsis, episodes: s.episodes })
      }, [p.updatedAt, p.id])
      useEffect(() => {
        if (!s.episodes.some(ep => ep.id === episodeId)) setEpisodeId((s.episodes[0] && s.episodes[0].id) || '')
      }, [s.episodes, episodeId])

      const active = draft.episodes.find(ep => ep.id === episodeId) || draft.episodes[0] || null

      const save = async (patch) => {
        try {
          await rpc('updateScript', { projectId: p.id, patch })
          dirtyRef.current = false
          await refresh()
        } catch (e) { notify(e.message, 'error') }
      }
      const patchActive = (patch) => {
        if (!active) return
        dirtyRef.current = true
        const episodes = draft.episodes.map(ep => (ep.id === active.id ? { ...ep, ...patch } : ep))
        setDraft({ ...draft, episodes })
        return episodes
      }
      const commitEpisode = async (patch) => {
        const episodes = patchActive(patch)
        if (episodes) await save({ episodes })
      }
      const handleSelect = (e) => {
        const el = e.target
        if (!el || typeof el.selectionStart !== 'number') return
        const text = String(el.value || '').slice(el.selectionStart, el.selectionEnd || 0)
        onSelectionText(text.length >= 2 ? text : '')
      }
      const addEpisode = () => {
        const episodes = [...draft.episodes, { id: '', title: `第 ${draft.episodes.length + 1} 集`, summary: '', scriptText: '' }]
        setDraft({ ...draft, episodes })
        dirtyRef.current = true
        save({ episodes })
      }
      const deleteEpisode = (id) => {
        const episodes = draft.episodes.filter(ep => ep.id !== id)
        setDraft({ ...draft, episodes })
        dirtyRef.current = true
        save({ episodes })
      }

      const head = h('div', { className: 'dc-row dc-wrap' },
        h(Button, { size: 'sm', variant: 'primary', icon: 'sparkles', onClick: onGenerate }, t('script.generate', 'AI 生成/重写剧本')),
        h(Button, { size: 'sm', icon: 'upload', onClick: () => fileRef.current && fileRef.current.click() }, t('script.import', '导入剧本文本')),
        h('input', { ref: fileRef, type: 'file', accept: '.txt,.md', style: { display: 'none' }, onChange: async (e) => {
          const f = e.target.files && e.target.files[0]
          e.target.value = ''
          if (!f) return
          const text = await f.text()
          await save({ scriptText: text })
          notify('剧本文本已导入', 'success')
        } }),
        h('span', { className: 'dc-spacer' }),
        h('span', { className: 'dc-tiny dc-muted' }, `剧本版本 v${p.scriptVersion} · 划选文本可「加入对话」`))

      const meta = h('div', { className: 'dc-form-grid' },
        h(Field, { label: t('script.logline', '故事梗概') },
          h(CommitInput, { value: draft.logline, onCommit: (v) => save({ logline: v }), placeholder: '一句话说清主角、冲突与结局' })),
        h(Field, { label: t('script.synopsis', '故事简介') },
          h(CommitInput, { value: draft.synopsis, onCommit: (v) => save({ synopsis: v }), multiline: true, rows: 2 })))

      const body = active
        ? h('div', { className: 'dc-col' },
          h(CommitInput, { value: active.title, onCommit: (v) => commitEpisode({ title: v }), className: 'dc-input dc-bold' }),
          h(CommitInput, { value: active.summary, onCommit: (v) => commitEpisode({ summary: v }), multiline: true, rows: 2, placeholder: '本集梗概' }),
          h(Field, { label: t('script.body', '剧本正文（场次、动作、台词）') },
            h(CommitInput, { value: active.scriptText, onCommit: (v) => commitEpisode({ scriptText: v }), multiline: true, rows: 14, className: 'dc-script-body', placeholder: '【场次】客厅 日 内\n【人物】…\n△ 动作描述\n主角：台词' })))
        : h(EmptyState, { icon: 'book', title: '还没有剧本', description: t('script.empty', '填写目标后点击「AI 生成/重写剧本」，或让右侧 Agent 代劳。') })

      return h('div', { className: 'dc-col', onMouseUp: handleSelect, onKeyUp: handleSelect },
        head, meta, body)
    }

    function AnchorCard({ kind, entity, asset, busy, onGenerate, onOpenAsset }) {
      return h('div', { className: 'dc-anchor-card' },
        h('div', { className: 'dc-anchor-thumb', onClick: () => asset && onOpenAsset(asset) },
          asset
            ? h('img', { src: asset.url, alt: entity.name, loading: 'lazy' })
            : h('div', { className: 'dc-media-placeholder' }, h(Icon, { name: kind === 'character' ? 'users' : 'map', size: 18 }))),
        h('div', { className: 'dc-col', style: { gap: 2, flex: 1, minWidth: 0 } },
          h('div', { className: 'dc-small dc-bold dc-ellipsis', title: entity.name }, entity.name),
          h('div', { className: 'dc-tiny dc-muted dc-clamp2' }, kind === 'character' ? entity.appearance : entity.description),
          h('div', { className: 'dc-row' },
            h(Button, { size: 'sm', icon: 'sparkles', disabled: busy, onClick: () => onGenerate(entity) }, asset ? '重生成' : '生成锚点'))))
    }

    function Preproduction({ data, t, refresh, onOpenAsset }) {
      const p = data.project
      const [busy, setBusy] = useState(false)
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])
      const generate = async (target) => {
        setBusy(true)
        try {
          const r = await rpc('generateAnchorAssets', { projectId: p.id, target })
          await refresh()
          if (r && r.confirmationRequired) notify('已生成锚点生产确认卡，请在右侧点击「继续」', 'info')
          else if (r && r.started) notify('锚点生成任务已启动', 'info')
        } catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      }
      const missing = [...p.script.characters.filter(c => !c.anchorAssetId), ...p.script.scenes.filter(s => !s.anchorAssetId)]
      return h('div', { className: 'dc-card dc-col' },
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          h('span', { className: 'dc-bold dc-small' }, t('script.characters', '角色与一致性锚点')),
          missing.length
            ? h(Button, { size: 'sm', variant: 'primary', icon: 'sparkles', disabled: busy, onClick: () => generate({}) }, `生成全部（${missing.length}）`)
            : h(Pill, { tone: 'green' }, '已齐全')),
        p.script.characters.length
          ? h('div', { className: 'dc-col', style: { gap: 6 } },
            p.script.characters.map(c => h(AnchorCard, { key: c.id, kind: 'character', entity: c, asset: assetsById[c.anchorAssetId], busy, onGenerate: (entity) => generate({ characterId: entity.id, force: true }), onOpenAsset })))
          : h('div', { className: 'dc-tiny dc-muted' }, 'AI 生成剧本后将自动提炼角色与外貌锚点。'),
        h('div', { className: 'dc-bold dc-small', style: { marginTop: 4 } }, t('script.scenes', '场景基准图')),
        p.script.scenes.length
          ? h('div', { className: 'dc-col', style: { gap: 6 } },
            p.script.scenes.map(s => h(AnchorCard, { key: s.id, kind: 'scene', entity: s, asset: assetsById[s.anchorAssetId], busy, onGenerate: (entity) => generate({ sceneId: entity.id, force: true }), onOpenAsset })))
          : h('div', { className: 'dc-tiny dc-muted' }, '暂无场景设定。'),
        h('div', { className: 'dc-tiny dc-muted' }, `R2V 参考图顺序：${R2V_ORDER.join(' → ')}`))
    }

    function WorkGraphPanel({ data, t, onLocate, onContinue, onRegenerate, busy }) {
      const nodes = data.project.workGraph || []
      const [expanded, setExpanded] = useState(false)
      const counts = { done: 0, running: 0, paused: 0 }
      for (const n of nodes) if (counts[n.status] !== undefined) counts[n.status] += 1
      const visible = expanded ? nodes : nodes.slice(0, 14)
      return h('div', { className: 'dc-card dc-graph' },
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          h('span', { className: 'dc-bold dc-small' }, '制作工作图'),
          h('div', { className: 'dc-row' },
            h(Pill, { tone: 'green' }, `完成 ${counts.done}`),
            counts.paused ? h(Pill, { tone: 'amber' }, `暂停 ${counts.paused}`) : null)),
        h('div', { className: 'dc-graph-list' },
          visible.map(node => h('div', {
            key: node.key, className: cls('dc-graph-node', `dc-graph-${node.status}`), title: node.holdReason || node.label, onClick: () => onLocate(node),
          },
            h('span', { className: 'dc-graph-dot' }),
            h('span', { className: 'dc-small dc-ellipsis', style: { flex: 1 } }, node.label),
            node.status === 'running' ? h('span', { className: 'dc-tiny dc-muted' }, `${node.progress || 0}%`) : null,
            node.status === 'paused' && node.kind === 'shot_video'
              ? h(IconButton, { icon: 'refresh', title: '显式重做此节点', size: 'sm', onClick: (e) => { e.stopPropagation(); onRegenerate(node) } })
              : null))),
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          nodes.length > 14
            ? h('button', { type: 'button', className: 'dc-link-btn', onClick: () => setExpanded(!expanded) }, expanded ? '收起' : `展开全部 ${nodes.length} 个节点`)
            : h('span', null),
          h(Button, { size: 'sm', variant: 'primary', icon: 'play', loading: busy, onClick: onContinue }, t('nav.continue', '继续制作'))))
    }

    function SourceIntel({ data, t, refresh, onOpenAsset, onAddSegment }) {
      const p = data.project
      const [goal, setGoal] = useState(p.goal || '')
      const [target, setTarget] = useState(60)
      const [busy, setBusy] = useState('')
      const media = data.assets.filter(a => a.kind === 'video' || a.kind === 'audio')
      const run = async (step, args) => {
        setBusy(step)
        try {
          await rpc('startStep', { projectId: p.id, step, args })
          await refresh()
          notify('任务已启动，可在右侧「任务」查看进度', 'info')
        } catch (e) { notify(e.message, 'error') } finally { setBusy('') }
      }
      return h('div', { className: 'dc-col' },
        h('div', { className: 'dc-card dc-col' },
          h('div', { className: 'dc-small dc-muted' }, '素材剪辑闭环：先用关键帧 VLM + ASR 理解画面与人声、定位高光时刻，再由 AI 剪辑导演挑选片段编排时间线与字幕。'),
          h(Field, { label: '剪辑目标' }, h(CommitInput, { value: goal, onCommit: setGoal, multiline: true, rows: 2, placeholder: '如：剪成 1 分钟搞笑猫咪合集，节奏紧凑' })),
          h('div', { className: 'dc-row dc-wrap' },
            h('span', { className: 'dc-small dc-muted' }, '目标时长（秒）'),
            h(CommitInput, { value: target, type: 'number', min: 5, max: 600, step: 5, width: 80, onCommit: setTarget }),
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', icon: 'eye', loading: busy === 'analyze', onClick: () => run('analyze') }, '① 理解素材'),
            h(Button, { size: 'sm', variant: 'primary', icon: 'scissors', loading: busy === 'roughcut', onClick: () => run('roughcut', { goal, targetDurationSec: Number(target) || 60 }) }, '② 生成高光剪辑方案'))),
        media.length ? media.map(a => h('div', { key: a.id, className: 'dc-card dc-col', style: { gap: 6 } },
          h('div', { className: 'dc-row' },
            h('div', { className: 'dc-asset-mini', onClick: () => onOpenAsset(a) }, h(MediaView, { asset: a, height: 54 })),
            h('div', { className: 'dc-col', style: { gap: 1, flex: 1, minWidth: 0 } },
              h('span', { className: 'dc-small dc-bold dc-ellipsis' }, a.name),
              h('span', { className: 'dc-tiny dc-muted' }, `${a.durationSec ? a.durationSec.toFixed(1) + 's' : ''}${a.width ? ` · ${a.width}×${a.height}` : ''}`)),
            a.analysis && a.analysis.summary ? h(Pill, { tone: 'green' }, '已理解') : h(Pill, { tone: 'amber' }, '待理解')),
          a.analysis && a.analysis.summary ? h('div', { className: 'dc-small dc-muted' }, a.analysis.summary) : null,
          a.analysis && a.analysis.transcript ? h('div', { className: 'dc-tiny dc-muted dc-clamp2' }, `人声：${a.analysis.transcript}`) : null,
          (a.analysis && a.analysis.suggestedSegments || []).map((seg, i) => h('div', { key: i, className: 'dc-row', style: { justifyContent: 'space-between' } },
            h('span', { className: 'dc-tiny' }, `${Number(seg.start).toFixed(1)}s – ${Number(seg.end).toFixed(1)}s · ${seg.reason || '高光'}`),
            h(Button, { size: 'sm', variant: 'ghost', icon: 'plus', onClick: () => onAddSegment(a, seg) }, '加入时间线')))))
          : h(EmptyState, { icon: 'film', title: '还没有素材', description: '在「资产库」上传视频或音频素材后，回到这里进行理解与剪辑。' }))
    }

    function BlueprintView({ data, t, health, refresh, onOpenAsset, onSelectionText, onNavigate, onContinue, onAddSegment, onAddRef, initialCenterTab }) {
      const p = data.project
      const isEdit = p.kind === 'edit'
      const [centerTab, setCenterTab] = useState(initialCenterTab || (isEdit ? 'source' : 'script'))
      const [episodeId, setEpisodeId] = useState('')
      const [selectedShotId, setSelectedShotId] = useState('')
      const [busy, setBusy] = useState(false)

      useEffect(() => { setCenterTab(isEdit ? 'source' : 'script') }, [isEdit, p.id])

      const confirmScript = async () => {
        setBusy(true)
        try { await rpc('confirmScript', { projectId: p.id }); await refresh(); notify('剧本已确认，媒体制作已开放', 'success') }
        catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      }
      const returnToScript = async () => {
        setBusy(true)
        try { await rpc('returnToScript', { projectId: p.id }); await refresh(); notify('已返回剧本阶段，媒体生成暂停') }
        catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      }
      const generateScript = async () => {
        try { await rpc('startStep', { projectId: p.id, step: 'script', args: { prompt: p.goal } }); await refresh(); notify('AI 编剧任务已启动', 'info') }
        catch (e) { notify(e.message, 'error') }
      }
      const locate = (node) => {
        if (node.kind === 'shot_image' || node.kind === 'shot_video') { setCenterTab('storyboard'); setSelectedShotId(node.shotId || '') }
        else if (node.kind === 'script') setCenterTab('script')
        else if (node.kind === 'timeline') onNavigate('workbench')
        else if (node.kind === 'render') onNavigate('final')
      }
      const guideAction = (key) => {
        if (key === 'models') return
        if (key === 'script') { setCenterTab('script'); return }
        if (key === 'confirm') { if (!data.scriptAllowed) confirmScript(); return }
        if (key === 'anchors') return
        if (key === 'storyboard') { setCenterTab('storyboard'); return }
        if (key === 'videos') { setCenterTab('storyboard'); return }
        if (key === 'render') onNavigate('final')
      }

      const left = h('div', { className: 'dc-bp-left dc-scroll' },
        h(GuideChecklist, { data, health, t, onAction: guideAction }),
        !isEdit ? h(EpisodeRail, {
          data, t, activeId: episodeId, onSelect: (id) => { setEpisodeId(id); setCenterTab('script') },
          onAdd: async () => {
            const episodes = [...p.script.episodes, { id: '', title: `第 ${p.script.episodes.length + 1} 集`, summary: '', scriptText: '' }]
            try { await rpc('updateScript', { projectId: p.id, patch: { episodes } }); await refresh() } catch (e) { notify(e.message, 'error') }
          },
          onDelete: async (id) => {
            const episodes = p.script.episodes.filter(ep => ep.id !== id)
            try { await rpc('updateScript', { projectId: p.id, patch: { episodes } }); await refresh() } catch (e) { notify(e.message, 'error') }
          },
        }) : null)

      const centerTabs = isEdit
        ? [{ value: 'source', label: '素材理解与剪辑', icon: 'eye' }]
        : [{ value: 'script', label: t('script.title', '剧本'), icon: 'book' }, { value: 'storyboard', label: `分镜（${p.storyboard.length}）`, icon: 'grid' }]

      const center = h('div', { className: 'dc-bp-center dc-scroll' },
        centerTabs.length > 1 ? h(Tabs, { tabs: centerTabs, value: centerTab, onChange: setCenterTab }) : null,
        centerTab === 'script' && !isEdit ? h(ScriptEditor, { data, t, refresh, onSelectionText, onGenerate: generateScript }) : null,
        centerTab === 'storyboard' && !isEdit ? h(StoryboardGrid, { data, t, refresh, onOpenAsset, selectedShotId, onSelectShot: setSelectedShotId, onAddRef }) : null,
        isEdit ? h(SourceIntel, { data, t, refresh, onOpenAsset, onAddSegment }) : null)

      const right = h('div', { className: 'dc-bp-right dc-scroll' },
        !isEdit ? h(Preproduction, { data, t, refresh, onOpenAsset }) : null,
        h(WorkGraphPanel, {
          data, t, busy, onLocate: locate, onContinue,
          onRegenerate: async (node) => {
            if (!node.shotId) return
            try {
              const r = await rpc('generateShotVideo', { projectId: p.id, shotId: node.shotId, explicitContinue: true })
              await refresh()
              if (r && r.confirmationRequired) notify('已生成生产确认卡，请在右侧点击「继续」', 'info')
            } catch (e) { notify(e.message, 'error') }
          },
        }))

      return h('div', { className: 'dc-blueprint' },
        h(StageControl, { data, t, busy, onConfirm: confirmScript, onReturn: returnToScript }),
        h('div', { className: 'dc-bp-body' }, left, center, right))
    }

// ---- 45-storyboard.js ----
    // ---- storyboard -----------------------------------------------------------
    function ShotCard({ shot, image, video, selected, mode, onModeChange, busy, onSelect, onGenerateImage, onGenerateVideo, onEdit, onAddRef, onDelete }) {
      const preview = video || image
      const status = shot.videoAssetId ? 'video' : shot.imageAssetId ? 'image' : 'draft'
      const statusLabel = shot.videoAssetId ? '已出片' : shot.imageAssetId ? '已出图' : (shot.status === 'generating' ? '生成中' : '待生成')
      return h('div', { className: cls('dc-shot-card', selected && 'selected'), onClick: onSelect },
        h('div', { className: 'dc-shot-thumb' },
          preview
            ? h(MediaView, { asset: preview, height: 118 })
            : h('div', { className: 'dc-media-placeholder', style: { height: 118 } }, h(Icon, { name: 'image', size: 18 })),
          h('span', { className: 'dc-shot-index' }, `#${shot.index}`),
          h('span', { className: cls('dc-shot-status', `dc-shot-status-${status}`) }, statusLabel)),
        h('div', { className: 'dc-shot-body' },
          h('div', { className: 'dc-small dc-bold dc-ellipsis', title: shot.title }, shot.title),
          h('div', { className: 'dc-tiny dc-muted' }, `${shot.shotType} · ${shot.cameraMovement} · ${shot.durationSec}s`),
          h('div', { className: 'dc-tiny dc-muted dc-clamp2' }, shot.description || shot.imagePrompt),
          shot.subtitle ? h('div', { className: 'dc-tiny dc-shot-sub dc-clamp2' }, `字幕：${shot.subtitle}`) : null,
          h('div', { className: 'dc-shot-actions', onClick: e => e.stopPropagation() },
            h(Button, { size: 'sm', icon: 'image', disabled: Boolean(busy), onClick: onGenerateImage }, shot.imageAssetId ? '重做图' : '分镜图'),
            h('select', {
              className: 'dc-select', style: { width: 66, height: 25, padding: '0 4px', fontSize: 11 }, value: mode, title: '视频生成模式',
              onChange: e => onModeChange(e.target.value),
            }, h('option', { value: 'auto' }, '自动'), h('option', { value: 'r2v' }, 'R2V'), h('option', { value: 'i2v' }, 'I2V'), h('option', { value: 't2v' }, 'T2V')),
            h(Button, { size: 'sm', icon: 'film', disabled: Boolean(busy), onClick: onGenerateVideo }, shot.videoAssetId ? '重做视频' : '生成视频'),
            h('span', { className: 'dc-spacer' }),
            h(IconButton, { icon: 'edit', title: '编辑镜头', size: 'sm', onClick: onEdit }),
            h(IconButton, { icon: 'at', title: '引用到 Agent', size: 'sm', onClick: onAddRef }),
            h(IconButton, { icon: 'trash', title: '删除镜头', size: 'sm', onClick: onDelete }))))
    }

    function ShotEditModal({ shot, data, onClose, onSaved }) {
      const [form, setForm] = useState(() => cloneJson(shot) || shot)
      const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }))
      const images = data.assets.filter(a => a.kind === 'image')
      const refs = form.refAssetIds || []
      const toggleRef = (id) => set('refAssetIds', refs.includes(id) ? refs.filter(x => x !== id) : [...refs, id])
      const save = async () => {
        try {
          await rpc('updateShot', { projectId: data.project.id, shotId: shot.id, patch: form })
          onSaved()
        } catch (e) { notify(e.message, 'error') }
      }
      return h(Modal, {
        title: `编辑镜头 #${shot.index} — ${shot.title}`, subtitle: '分镜拆分与镜头说明调整不会打断剧本确认状态', onClose, width: 780,
        footer: [h(Button, { key: 'c', onClick: onClose }, '取消'), h(Button, { key: 's', variant: 'primary', icon: 'save', onClick: save }, '保存镜头')],
      },
        h('div', { className: 'dc-form-grid' },
          h(Field, { label: '标题' }, h(CommitInput, { value: form.title, onCommit: v => set('title', v) })),
          h(Field, { label: '时长（秒）' }, h(CommitInput, { value: form.durationSec, type: 'number', min: 1, max: 30, step: 0.5, onCommit: v => set('durationSec', Number(v)) })),
          h(Field, { label: '景别' }, h(CommitInput, { value: form.shotType, onCommit: v => set('shotType', v) })),
          h(Field, { label: '运镜' }, h(CommitInput, { value: form.cameraMovement, onCommit: v => set('cameraMovement', v) }))),
        h(Field, { label: '画面描述' }, h(CommitInput, { value: form.description, onCommit: v => set('description', v), multiline: true, rows: 2 })),
        h(Field, { label: '分镜图提示词（imagePrompt）' }, h(CommitInput, { value: form.imagePrompt, onCommit: v => set('imagePrompt', v), multiline: true, rows: 2 })),
        h(Field, { label: '视频运动提示词（videoPrompt）' }, h(CommitInput, { value: form.videoPrompt, onCommit: v => set('videoPrompt', v), multiline: true, rows: 2 })),
        h('div', { className: 'dc-form-grid' },
          h(Field, { label: '台词' }, h(CommitInput, { value: form.dialogue, onCommit: v => set('dialogue', v), multiline: true, rows: 2 })),
          h(Field, { label: '屏幕字幕（简洁无表情）' }, h(CommitInput, { value: form.subtitle, onCommit: v => set('subtitle', v), multiline: true, rows: 2 }))),
        h('div', { className: 'dc-col', style: { gap: 6 } },
          h('span', { className: 'dc-field-label' }, `指定参考资产（顺序规则：${R2V_ORDER.join(' → ')}）`),
          images.length
            ? h('div', { className: 'dc-row dc-wrap' },
              images.map(a => h('button', {
                key: a.id, type: 'button', className: cls('dc-ref-chip', refs.includes(a.id) && 'active'), onClick: () => toggleRef(a.id),
              }, refs.includes(a.id) ? h(Icon, { name: 'check', size: 12 }) : null, h('span', { className: 'dc-ellipsis', style: { maxWidth: 150 } }, a.name))))
            : h('div', { className: 'dc-tiny dc-muted' }, '暂无可选图片资产。生成角色/场景锚点或分镜图后，可在此指定参考图。')))
    }

    function StoryboardGrid({ data, t, refresh, onOpenAsset, selectedShotId, onSelectShot, onAddRef }) {
      const p = data.project
      const [busy, setBusy] = useState('')
      const [editing, setEditing] = useState(null)
      const [modes, setModes] = useState({})
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])

      const act = async (key, fn) => {
        setBusy(key)
        try {
          const r = await fn()
          await refresh()
          if (r && r.confirmationRequired) notify('已生成付费生产确认卡，请在右侧确认区点击「继续」', 'info')
          else if (r && r.started) notify('任务已启动，可在右侧「任务」查看进度', 'info')
          else if (r && r.job) notify('任务已启动，可在右侧「任务」查看进度', 'info')
        } catch (e) { notify(e.message, 'error') } finally { setBusy('') }
      }

      const toolbar = h('div', { className: 'dc-row dc-wrap' },
        h(Button, { size: 'sm', variant: 'primary', icon: 'sparkles', disabled: Boolean(busy), onClick: () => act('split', () => rpc('startStep', { projectId: p.id, step: 'storyboard', args: { mode: 'replace' } })) }, 'AI 拆分分镜'),
        h(Button, { size: 'sm', icon: 'image', disabled: Boolean(busy), onClick: () => act('images', () => rpc('generateBatchShotImages', { projectId: p.id })) }, '批量分镜图'),
        h(Button, { size: 'sm', icon: 'film', disabled: Boolean(busy), onClick: () => act('videos', () => rpc('generateBatchShotVideos', { projectId: p.id })) }, '批量视频'),
        h(Button, { size: 'sm', variant: 'ghost', icon: 'refresh', disabled: Boolean(busy), onClick: () => act('sync', () => rpc('batchShotPrompts', { projectId: p.id })) }, '同步提示词'),
        h('span', { className: 'dc-spacer' }),
        h('span', { className: 'dc-tiny dc-muted' }, '手动重做会暂停后续节点，可用「继续制作」恢复'))

      if (!p.storyboard.length) {
        return h('div', { className: 'dc-col' }, toolbar,
          h(EmptyState, { icon: 'grid', title: '还没有分镜', description: '先准备好剧本，然后点击「AI 拆分分镜」，系统会按场景、角色与动作拆分镜头并生成提示词。' }))
      }

      return h('div', { className: 'dc-col' },
        toolbar,
        h('div', { className: 'dc-shot-grid' },
          p.storyboard.map(shot => h(ShotCard, {
            key: shot.id, shot,
            image: assetsById[shot.imageAssetId] || null,
            video: assetsById[shot.videoAssetId] || null,
            selected: selectedShotId === shot.id,
            mode: modes[shot.id] || 'auto',
            onModeChange: (value) => setModes({ ...modes, [shot.id]: value }),
            busy,
            onSelect: () => onSelectShot(shot.id),
            onGenerateImage: () => act(`img_${shot.id}`, () => rpc('generateShotImage', { projectId: p.id, shotId: shot.id })),
            onGenerateVideo: () => act(`vid_${shot.id}`, () => rpc('generateShotVideo', { projectId: p.id, shotId: shot.id, mode: (modes[shot.id] || 'auto') === 'auto' ? undefined : modes[shot.id] })),
            onEdit: () => setEditing(shot),
            onAddRef: () => onAddRef && onAddRef({ type: 'shot', id: shot.id, label: `@#${shot.index} ${shot.title}` }),
            onDelete: async () => {
              try { await rpc('deleteShot', { projectId: p.id, shotId: shot.id }); await refresh() } catch (e) { notify(e.message, 'error') }
            },
          }))),
        editing ? h(ShotEditModal, { shot: editing, data, onClose: () => setEditing(null), onSaved: async () => { setEditing(null); await refresh() } }) : null)
    }

// ---- 50-workbench.js ----
    // ---- workbench: live preview monitor, multi-track timeline, inspector ------
    function createPlayback() {
      const store = createStore({ time: 0, playing: false })
      // Self-reference keeps both `useStore(playback, …)` and `playback.store.set(…)` valid.
      store.store = store
      return store
    }

    function findClipAt(clips, time) {
      for (const clip of clips) {
        if (time >= clip.start && time < clip.start + clip.duration) return clip
      }
      return null
    }

    function nextClipAfter(clips, clip) {
      const index = clips.findIndex(c => c.id === clip.id)
      return index >= 0 && index + 1 < clips.length ? clips[index + 1] : null
    }

    /** Real-time composition of the timeline: video clips, subtitles, overlays and audio tracks. */
    function PreviewMonitor({ data, t, playback, selection, showRendered, onToggleRendered }) {
      const time = useStore(playback, s => s.time)
      const playing = useStore(playback, s => s.playing)
      const tl = data.project.timeline
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])
      const videoClips = useMemo(() => tl.clips.filter(c => c.trackId === 'video').sort((a, b) => a.start - b.start), [tl.clips])
      const duration = useMemo(() => Math.max(1, timelineDuration(tl)), [tl])
      const latestRender = (data.renders || [])[0] || null
      const videoRef = useRef(null)
      const stageRef = useRef(null)
      const audioRefs = useRef({})
      const rafRef = useRef(0)
      const lastTsRef = useRef(0)
      const stallRef = useRef(0)
      const [stageWidth, setStageWidth] = useState(640)
      const [loop, setLoop] = useState(false)

      const liveRef = useRef({})
      liveRef.current = { time, playing, videoClips, duration, assetsById, loop }

      const activeClip = findClipAt(videoClips, time)
      const activeAsset = activeClip ? assetsById[activeClip.assetId] : null
      const activeIsVideo = Boolean(activeAsset && activeAsset.kind === 'video')

      const fallbackAsset = useMemo(() => {
        if (videoClips.length || !selection) return null
        if (selection.type === 'asset') return assetsById[selection.id] || null
        if (selection.type === 'clip') {
          const clip = tl.clips.find(c => c.id === selection.id)
          return clip ? assetsById[clip.assetId] || null : null
        }
        if (selection.type === 'shot') {
          const shot = data.project.storyboard.find(s => s.id === selection.id)
          return shot ? (assetsById[shot.videoAssetId] || assetsById[shot.imageAssetId] || null) : null
        }
        return null
      }, [videoClips.length, selection, assetsById, tl.clips, data.project.storyboard])

      // Playback clock: video clips are driven by the element, everything else by wall time.
      useEffect(() => {
        if (!playing || showRendered) return undefined
        lastTsRef.current = 0
        stallRef.current = 0
        // Where to go once a clip has finished: next clip, loop, or stop at the end.
        const pastEnd = (st, clip, atEnd) => {
          const following = nextClipAfter(st.videoClips, clip)
          if (following) return { time: following.start, stop: false }
          if (st.loop) return { time: 0, stop: false }
          return { time: atEnd, stop: true }
        }
        const step = (ts) => {
          const st = liveRef.current
          const v = videoRef.current
          const clip = findClipAt(st.videoClips, st.time)
          const asset = clip ? st.assetsById[clip.assetId] : null
          const isVideo = Boolean(clip && asset && asset.kind === 'video')
          const videoDriven = Boolean(isVideo && v && v.readyState >= 2 && !v.seeking && !v.error)
          const dt = lastTsRef.current ? Math.min(0.1, (ts - lastTsRef.current) / 1000) : 0
          let next = st.time
          let stop = false
          if (videoDriven) {
            stallRef.current = 0
            const rel = v.currentTime - (clip.sourceStart || 0)
            if (rel >= clip.duration - 0.03) ({ time: next, stop } = pastEnd(st, clip, st.duration))
            else next = clip.start + Math.max(0, rel)
          } else if (!isVideo || (v && v.error)) {
            next = st.time + dt
            if (clip && next >= clip.start + clip.duration) ({ time: next, stop } = pastEnd(st, clip, clip.start + clip.duration))
            else if (!clip && next >= st.duration) {
              if (st.loop) next = 0
              else { next = st.duration; stop = true }
            }
          } else {
            // Waiting for the video element: keep the clock moving if it stalls for too long.
            stallRef.current += dt
            if (stallRef.current > 1.5) {
              next = st.time + dt
              if (next >= clip.start + clip.duration) ({ time: next, stop } = pastEnd(st, clip, clip.start + clip.duration))
            }
          }
          lastTsRef.current = ts
          playback.store.set(stop ? { time: next, playing: false } : { time: next })
          if (!stop) rafRef.current = requestAnimationFrame(step)
        }
        rafRef.current = requestAnimationFrame(step)
        return () => cancelAnimationFrame(rafRef.current)
      }, [playing, showRendered, playback])

      // Keep the video element bound to the active clip and the playhead.
      useEffect(() => {
        const v = videoRef.current
        if (!v || showRendered) return
        if (!activeIsVideo) {
          if (!v.paused) v.pause()
          return
        }
        const src = activeAsset.url
        const desired = (activeClip.sourceStart || 0) + Math.max(0, time - activeClip.start)
        if (v.dataset.src !== src) {
          v.dataset.src = src
          v.src = src
          v.currentTime = desired
        } else if (!v.seeking && Math.abs(v.currentTime - desired) > (playing ? 0.6 : 0.25)) {
          v.currentTime = desired
        }
        v.volume = clamp(activeClip.volume === undefined ? 1 : Number(activeClip.volume), 0, 1)
        v.muted = Boolean(activeClip.muted)
        if (playing) {
          if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}) }
        } else if (!v.paused) {
          v.pause()
        }
      }, [activeIsVideo, activeClip && activeClip.id, activeClip && activeClip.assetId, activeAsset && activeAsset.url, playing, showRendered, time])

      // Voice-over and music tracks follow the playhead.
      useEffect(() => {
        for (const track of tl.audioTracks || []) {
          const el = audioRefs.current[track.id]
          const asset = assetsById[track.assetId]
          if (!el || !asset) continue
          const rel = time - (track.start || 0)
          const span = track.durationSec || asset.durationSec || 0
          const inside = rel >= 0 && (span ? rel < span : true)
          if (!inside || !playing || showRendered) {
            if (!el.paused) el.pause()
            continue
          }
          if (Math.abs(el.currentTime - rel) > 0.3) el.currentTime = rel
          el.volume = clamp(track.volume === undefined ? 0.8 : Number(track.volume), 0, 1)
          if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}) }
        }
      }, [time, playing, showRendered, tl.audioTracks, assetsById])

      useEffect(() => {
        const el = stageRef.current
        if (!el || typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(() => setStageWidth(el.clientWidth || 640))
        observer.observe(el)
        return () => observer.disconnect()
      }, [])

      const togglePlay = () => {
        if (showRendered) return
        if (!playing && time >= duration - 0.05) playback.store.set({ time: 0, playing: true })
        else playback.store.set({ playing: !playing })
      }
      const stepFrame = (dir) => playback.store.set({ playing: false, time: clamp(time + dir / 30, 0, duration) })
      const fullscreen = () => {
        const el = stageRef.current
        if (el && el.requestFullscreen) el.requestFullscreen().catch(() => {})
      }

      const subtitle = (tl.subtitles || []).find(s => time >= s.start && time <= s.end)
      const overlayNodes = (tl.overlays || [])
        .filter(o => o.enabled !== false && time >= o.start && time <= o.end)
        .map(o => h('div', {
          key: o.id, className: 'dc-stage-overlay',
          style: {
            top: o.y !== undefined ? `${clamp(Number(o.y), 0, 0.92) * 100}%` : '14%',
            fontSize: Math.max(11, Math.round((o.fontSize || 30) * stageWidth * 0.0011)),
            color: o.color || '#fff',
          },
        }, o.text))
      const audioNodes = (tl.audioTracks || []).map(track => h('audio', {
        key: track.id, preload: 'auto',
        src: (assetsById[track.assetId] || {}).url || undefined,
        ref: (el) => { if (el) audioRefs.current[track.id] = el; else delete audioRefs.current[track.id] },
      }))

      let stageContent
      if (showRendered && latestRender) {
        stageContent = h('video', { key: 'rendered', src: latestRender.url, controls: true, autoPlay: true, className: 'dc-stage-video' })
      } else {
        const placeholder = h('div', { className: 'dc-stage-placeholder' },
          h(Icon, { name: 'film', size: 26 }),
          h('span', { className: 'dc-small' }, videoClips.length ? (activeClip ? activeClip.label : '—') : t('wb.emptyTimeline', '时间线为空：生成分镜视频或从资产库添加片段后即可预览')),
          activeClip && !activeAsset ? h('span', { className: 'dc-tiny dc-muted' }, '该片段尚未生成画面') : null)
        stageContent = h('div', { className: 'dc-stage-composite' },
          h('video', { ref: videoRef, className: 'dc-stage-video', playsInline: true, preload: 'auto', style: { display: activeIsVideo ? 'block' : 'none' } }),
          activeClip && !activeIsVideo && activeAsset && activeAsset.kind === 'image'
            ? h('img', { src: activeAsset.url, alt: activeClip.label, className: 'dc-stage-image' })
            : null,
          activeClip && !activeIsVideo && !(activeAsset && activeAsset.kind === 'image') ? placeholder : null,
          !videoClips.length ? (fallbackAsset ? h(MediaView, { asset: fallbackAsset, height: '100%' }) : placeholder) : null)
      }

      return h('div', { className: 'dc-monitor' },
        h('div', { className: 'dc-preview-stage', ref: stageRef },
          stageContent,
          !showRendered && subtitle ? h('div', { className: 'dc-stage-subtitle' }, subtitle.text) : null,
          !showRendered ? overlayNodes : null,
          audioNodes),
        h('div', { className: 'dc-transport' },
          h(IconButton, { icon: 'skipStart', title: '回到开头 (Home)', onClick: () => playback.store.set({ time: 0, playing: false }) }),
          h(IconButton, { icon: 'arrowLeft', title: '上一帧 (←)', onClick: () => stepFrame(-1) }),
          h(IconButton, { icon: playing ? 'pause' : 'play', title: '播放 / 暂停 (空格)', variant: 'primary', onClick: togglePlay }),
          h(IconButton, { icon: 'arrowRight', title: '下一帧 (→)', onClick: () => stepFrame(1) }),
          h(IconButton, { icon: 'skipEnd', title: '跳到结尾', onClick: () => playback.store.set({ time: duration, playing: false }) }),
          h('span', { className: 'dc-timecode' }, fmtTime(time, true), h('span', { className: 'dc-muted' }, ` / ${fmtTime(duration, true)}`)),
          h('span', { className: 'dc-spacer' }),
          h(IconButton, { icon: 'refresh', title: '循环播放', active: loop, onClick: () => setLoop(!loop) }),
          h(IconButton, { icon: 'maximize', title: '全屏预览', onClick: fullscreen }),
          latestRender
            ? h(Button, { size: 'sm', icon: 'eye', active: showRendered, onClick: onToggleRendered }, showRendered ? t('wb.backToDraft', '返回方案预览') : t('wb.showRendered', '查看成片'))
            : null))
    }

    function Timeline({ data, t, playback, selection, onSelect, onCommit, onAddRef, canUndo, canRedo, onUndo, onRedo, onRebuild }) {
      const tl = data.project.timeline
      const [px, setPx] = useState(36)
      const [snapOn, setSnapOn] = useState(true)
      const [drag, setDrag] = useState(null)
      const dragRef = useRef(null)
      const contentRef = useRef(null)
      const time = useStore(playback, s => s.time)
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])
      const duration = useMemo(() => Math.max(12, timelineDuration(tl) + 4), [tl])
      const width = duration * px
      const videoClips = useMemo(() => tl.clips.filter(c => c.trackId === 'video').sort((a, b) => a.start - b.start), [tl.clips])
      const audioAssets = useMemo(() => data.assets.filter(a => a.kind === 'audio'), [data.assets])

      const snapTime = useCallback((value, excludeId) => {
        if (!snapOn) return Math.round(value * 100) / 100
        const threshold = 8 / px
        const anchors = [0, time]
        for (const c of tl.clips) { if (c.id !== excludeId) anchors.push(c.start, c.start + c.duration) }
        for (const s of tl.subtitles) { if (s.id !== excludeId) anchors.push(s.start, s.end) }
        let best = value
        let bestDist = threshold
        for (const a of anchors) {
          const dist = Math.abs(a - value)
          if (dist < bestDist) { bestDist = dist; best = a }
        }
        return Math.round(best * 100) / 100
      }, [snapOn, px, time, tl.clips, tl.subtitles])

      const computeDragged = useCallback((kind, init, mode, dx) => {
        if (kind === 'video') {
          if (mode === 'trimL') {
            const delta = clamp(dx, -(init.sourceStart || 0), init.duration - 0.5)
            return { ...init, sourceStart: Math.max(0, (init.sourceStart || 0) + delta), duration: init.duration - delta }
          }
          if (mode === 'trimR') {
            const asset = assetsById[init.assetId]
            const maxDur = asset && asset.durationSec ? Math.max(0.5, asset.durationSec - (init.sourceStart || 0)) : Infinity
            return { ...init, duration: clamp(init.duration + dx, 0.5, maxDur) }
          }
          return init
        }
        const span = (init.end !== undefined ? init.end - init.start : init.duration) || 0
        if (mode === 'move') {
          const start = snapTime(Math.max(0, init.start + dx), init.id)
          return { ...init, start, ...(init.end !== undefined ? { end: start + span } : {}) }
        }
        if (mode === 'trimL') {
          const start = snapTime(clamp(init.start + dx, 0, init.start + span - 0.3), init.id)
          return { ...init, start, ...(init.end !== undefined ? { end: init.end } : {}) }
        }
        const end = snapTime(Math.max(init.start + 0.3, (init.end !== undefined ? init.end : init.start + span) + dx), init.id)
        return { ...init, ...(init.end !== undefined ? { end } : { duration: end - init.start }) }
      }, [snapTime, assetsById])

      const applyDraft = (kind, item) => {
        if (!drag || drag.id !== item.id) return item
        return computeDragged(kind, drag.init, drag.mode, drag.dx)
      }

      const commitDrag = (d) => {
        if (d.kind === 'video' && d.mode === 'move') {
          const pointerTime = d.init.start + d.dx
          const others = videoClips.filter(c => c.id !== d.id)
          let index = 0
          for (const c of others) if (pointerTime > c.start + c.duration / 2) index += 1
          const current = videoClips.findIndex(c => c.id === d.id)
          if (index !== current) onCommit([{ type: 'moveClip', clipId: d.id, index }])
          return
        }
        const next = computeDragged(d.kind, d.init, d.mode, d.dx)
        if (d.kind === 'video') {
          const ops = []
          if (d.mode === 'trimL' && (next.sourceStart !== d.init.sourceStart || next.duration !== d.init.duration)) {
            ops.push({ type: 'updateClip', clipId: d.id, sourceStart: next.sourceStart, duration: next.duration })
          } else if (d.mode === 'trimR' && next.duration !== d.init.duration) {
            ops.push({ type: 'updateClip', clipId: d.id, duration: next.duration })
          }
          if (ops.length) onCommit(ops)
        } else if (d.kind === 'subtitles') {
          if (next.start !== d.init.start || next.end !== d.init.end) onCommit([{ type: 'updateSubtitle', subtitleId: d.id, start: next.start, end: next.end }])
        } else if (d.kind === 'overlays') {
          if (next.start !== d.init.start || next.end !== d.init.end) onCommit([{ type: 'updateOverlay', overlayId: d.id, start: next.start, end: next.end }])
        } else if (d.kind === 'audio') {
          if (next.start !== d.init.start) onCommit([{ type: 'updateAudio', audioId: d.id, start: next.start }])
        }
      }
      const commitRef = useRef(commitDrag)
      commitRef.current = commitDrag

      const beginDrag = (e, item, kind, mode) => {
        e.stopPropagation()
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* capture is best-effort */ }
        const d = { id: item.id, kind, mode, startX: e.clientX, dx: 0, init: cloneJson(item) || item }
        dragRef.current = d
        setDrag(d)
        // Select on press as well, so selection works even when the browser suppresses click after a drag.
        onSelect({ type: typeOf(kind), id: item.id })
      }

      useEffect(() => {
        if (!drag) return undefined
        const onMove = (e) => {
          const d = dragRef.current
          if (!d) return
          d.dx = (e.clientX - d.startX) / px
          setDrag({ ...d })
        }
        const onUp = () => {
          const d = dragRef.current
          dragRef.current = null
          setDrag(null)
          if (!d || Math.abs(d.dx) * px < 3) return
          commitRef.current(d)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        window.addEventListener('pointercancel', onUp)
        window.addEventListener('blur', onUp)
        return () => {
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          window.removeEventListener('pointercancel', onUp)
          window.removeEventListener('blur', onUp)
        }
      }, [drag && drag.id, drag && drag.mode, px])

      const seekTo = useCallback((clientX) => {
        const el = contentRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        playback.store.set({ time: clamp((clientX - rect.left) / px, 0, duration) })
      }, [px, duration, playback])

      const onRulerDown = (e) => {
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* capture is best-effort */ }
        seekTo(e.clientX)
        const onMove = (ev) => seekTo(ev.clientX)
        const onUp = () => {
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          window.removeEventListener('pointercancel', onUp)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        window.addEventListener('pointercancel', onUp)
      }

      const ticks = useMemo(() => {
        const major = px >= 50 ? 1 : px >= 24 ? 2 : 5
        const out = []
        for (let s = 0; s <= Math.ceil(duration); s += 1) {
          if (s % major !== 0 && px < 14) continue
          out.push({ s, major: s % major === 0 })
        }
        return out
      }, [duration, px])

      const dropX = useMemo(() => {
        if (!drag || drag.kind !== 'video' || drag.mode !== 'move') return -1
        const pointerTime = drag.init.start + drag.dx
        const others = videoClips.filter(c => c.id !== drag.id)
        let index = 0
        for (const c of others) if (pointerTime > c.start + c.duration / 2) index += 1
        if (!others.length) return 0
        if (index >= others.length) return others[others.length - 1].start + others[others.length - 1].duration
        return others[index].start
      }, [drag, videoClips])

      const typeOf = (trackKey) => (trackKey === 'subtitles' ? 'subtitle' : trackKey === 'overlays' ? 'overlay' : trackKey === 'audio' ? 'audio' : 'clip')
      const labelOf = (trackKey, item) => {
        if (trackKey === 'subtitles' || trackKey === 'overlays') return item.text
        if (trackKey === 'audio') return (assetsById[item.assetId] || {}).name || '音频'
        return item.label
      }

      const renderItem = (trackKey, item) => {
        const drafted = applyDraft(trackKey, item)
        const type = typeOf(trackKey)
        const start = drafted.start || 0
        const asset = drafted.assetId ? assetsById[drafted.assetId] : null
        const span = trackKey === 'audio'
          ? (drafted.durationSec || (asset && asset.durationSec) || 4)
          : trackKey === 'subtitles' || trackKey === 'overlays'
            ? Math.max(0.3, (drafted.end || 0) - start)
            : Math.max(0.3, drafted.duration || 1)
        const selected = Boolean(selection && selection.type === type && selection.id === item.id)
        const thumb = trackKey === 'video' && asset ? (asset.kind === 'image' ? asset.url : asset.thumbnailUrl || '') : ''
        const label = labelOf(trackKey, drafted)
        return h('div', {
          key: item.id,
          className: cls('dc-clip', `dc-clip-${trackKey}`, selected && 'selected', drag && drag.id === item.id && 'dragging'),
          style: { left: start * px, width: Math.max(18, span * px), backgroundImage: thumb ? `url(${thumb})` : undefined },
          title: `${label} · ${start.toFixed(2)}s – ${(start + span).toFixed(2)}s`,
          onPointerDown: (e) => beginDrag(e, item, trackKey, 'move'),
          onClick: (e) => {
            e.stopPropagation()
            onSelect({ type, id: item.id })
            onAddRef({ type, id: item.id, label: label ? label.slice(0, 14) : type })
          },
        },
          trackKey !== 'audio' ? h('span', { className: 'dc-clip-handle dc-clip-handle-l', onPointerDown: (e) => beginDrag(e, item, trackKey, 'trimL') }) : null,
          h('span', { className: 'dc-clip-label' }, label),
          trackKey === 'video' && drafted.transitionIn ? h('span', { className: 'dc-clip-fade' }) : null,
          trackKey !== 'audio' ? h('span', { className: 'dc-clip-handle dc-clip-handle-r', onPointerDown: (e) => beginDrag(e, item, trackKey, 'trimR') }) : null)
      }

      const tracks = [
        { key: 'overlays', label: '文字叠层', icon: 'type', items: tl.overlays || [] },
        { key: 'video', label: '主视频轨', icon: 'film', items: videoClips },
        { key: 'subtitles', label: '字幕轨', icon: 'type', items: tl.subtitles || [] },
        { key: 'audio', label: '配音配乐', icon: 'music', items: tl.audioTracks || [] },
      ]
      const selectedClip = selection && selection.type === 'clip' ? tl.clips.find(c => c.id === selection.id) : null

      const toolbar = h('div', { className: 'dc-tl-toolbar' },
        h(IconButton, { icon: 'undo', title: '撤销 (Ctrl+Z)', disabled: !canUndo, onClick: onUndo }),
        h(IconButton, { icon: 'redo', title: '重做 (Ctrl+Shift+Z)', disabled: !canRedo, onClick: onRedo }),
        h('span', { className: 'dc-divider' }),
        h(Button, { size: 'sm', icon: 'scissors', disabled: !selectedClip, title: '在播放头处分割 (S)', onClick: () => onCommit([{ type: 'splitClip', clipId: selectedClip.id, atTime: time }]) }, t('wb.split', '分割')),
        h(Button, { size: 'sm', icon: 'trash', disabled: !selection, title: '删除所选 (Delete)', onClick: () => selection && onCommit([{ type: selection.type === 'subtitle' ? 'removeSubtitle' : selection.type === 'overlay' ? 'removeOverlay' : selection.type === 'audio' ? 'removeAudio' : 'removeClip', ...(selection.type === 'subtitle' ? { subtitleId: selection.id } : selection.type === 'overlay' ? { overlayId: selection.id } : selection.type === 'audio' ? { audioId: selection.id } : { clipId: selection.id }) }]) }, t('wb.delete', '删除')),
        h('span', { className: 'dc-divider' }),
        h(Button, { size: 'sm', icon: 'type', onClick: () => onCommit([{ type: 'addSubtitle', text: '新字幕', start: time, end: time + 3 }]) }, t('wb.addSubtitle', '字幕')),
        h(Button, { size: 'sm', icon: 'sparkles', onClick: () => onCommit([{ type: 'addOverlay', text: '标题文字', start: time, end: time + 4 }]) }, t('wb.addOverlay', '文字动效')),
        audioAssets.length
          ? h('select', {
            className: 'dc-select', style: { width: 150, height: 25, padding: '0 6px', fontSize: 11.5 }, value: '',
            onChange: (e) => { if (e.target.value) onCommit([{ type: 'addAudio', assetId: e.target.value, start: time, kind: 'music', volume: 0.5 }]) },
          }, h('option', { value: '' }, `+ ${t('wb.addAudio', '配乐/音频')}`), audioAssets.map(a => h('option', { key: a.id, value: a.id }, a.name)))
          : null,
        h('span', { className: 'dc-spacer' }),
        h(Button, { size: 'sm', variant: 'ghost', icon: 'layers', onClick: onRebuild }, t('wb.rebuild', '从分镜重建')),
        h('span', { className: 'dc-small dc-muted' }, t('wb.snap', '吸附')),
        h(Switch, { checked: snapOn, onChange: setSnapOn, label: t('wb.snap', '吸附') }),
        h(Icon, { name: 'zoomOut', size: 14 }),
        h('input', { type: 'range', min: 12, max: 120, value: px, className: 'dc-range', title: t('wb.zoom', '缩放'), onChange: e => setPx(Number(e.target.value)) }),
        h(Icon, { name: 'zoomIn', size: 14 }))

      return h('div', { className: 'dc-timeline' },
        toolbar,
        h('div', { className: 'dc-tl-scroll dc-scroll' },
          h('div', { className: 'dc-tl-inner', style: { width: width + 96 } },
            h('div', { className: 'dc-tl-row' },
              h('div', { className: 'dc-tl-label' }),
              h('div', { className: 'dc-tl-ruler', ref: contentRef, style: { width }, onPointerDown: onRulerDown },
                ticks.map(tick => h('span', { key: tick.s, className: cls('dc-tl-tick', tick.major && 'major'), style: { left: tick.s * px } }, tick.major ? `${tick.s}s` : '')),
                h('div', { className: 'dc-tl-playhead', style: { left: time * px } }))),
            tracks.map(track => h('div', { key: track.key, className: 'dc-tl-row' },
              h('div', { className: 'dc-tl-label' }, h(Icon, { name: track.icon, size: 13 }), h('span', null, track.label)),
              h('div', {
                className: cls('dc-tl-lane', `dc-tl-lane-${track.key}`), style: { width },
                onPointerDown: (e) => { seekTo(e.clientX); onSelect(null) },
              },
                track.items.map(item => renderItem(track.key, item)),
                track.key === 'video' && dropX >= 0 ? h('div', { className: 'dc-tl-drop', style: { left: dropX * px } }) : null,
                h('div', { className: 'dc-tl-playhead', style: { left: time * px } })))))),
        !videoClips.length ? h('div', { className: 'dc-tl-empty' }, t('wb.emptyTimeline', '时间线为空：生成分镜视频或从资产库添加片段后即可预览。')) : null)
    }

    function ElementInspector({ data, t, selection, time, onCommit, onSelect, onOpenAsset }) {
      const tl = data.project.timeline
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])
      const style = tl.subtitleStyle || {}

      if (!selection) {
        return h('div', { className: 'dc-inspector' },
          h('div', { className: 'dc-inspector-head' }, h(Icon, { name: 'type', size: 14 }), h('span', { className: 'dc-small dc-bold' }, t('wb.subtitleStyle', '字幕样式')),
            h('span', { className: 'dc-tiny dc-muted' }, '透明背景 · 无衬线 · 轻微描边阴影')),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: t('wb.fontSize', '字号') }, h(CommitInput, { value: style.fontSize || 18, type: 'number', min: 10, max: 60, step: 1, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { fontSize: Number(v) } }]) })),
            h(Field, { label: '底部边距' }, h(CommitInput, { value: style.bottomMarginV || 48, type: 'number', min: 0, max: 400, step: 2, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { bottomMarginV: Number(v) } }]) })),
            h(Field, { label: '描边' }, h(CommitInput, { value: style.outline === undefined ? 1.5 : style.outline, type: 'number', min: 0, max: 6, step: 0.5, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { outline: Number(v) } }]) })),
            h(Field, { label: '阴影' }, h(CommitInput, { value: style.shadow === undefined ? 2 : style.shadow, type: 'number', min: 0, max: 8, step: 0.5, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { shadow: Number(v) } }]) }))),
          h('div', { className: 'dc-tiny dc-muted' }, t('wb.noSelection', '点击时间线元素可精修，并自动加入 Agent 上下文。')))
      }

      const removeOp = () => {
        if (selection.type === 'subtitle') return { type: 'removeSubtitle', subtitleId: selection.id }
        if (selection.type === 'overlay') return { type: 'removeOverlay', overlayId: selection.id }
        if (selection.type === 'audio') return { type: 'removeAudio', audioId: selection.id }
        return { type: 'removeClip', clipId: selection.id }
      }
      const head = (icon, title, asset) => h('div', { className: 'dc-inspector-head' },
        h(Icon, { name: icon, size: 14 }),
        h('span', { className: 'dc-small dc-bold dc-ellipsis', style: { flex: 1 } }, title),
        asset ? h(IconButton, { icon: 'eye', title: '预览素材', size: 'sm', onClick: () => onOpenAsset(asset) }) : null,
        h(IconButton, { icon: 'x', title: '取消选择 (Esc)', size: 'sm', onClick: () => onSelect(null) }))

      if (selection.type === 'clip') {
        const clip = tl.clips.find(c => c.id === selection.id)
        if (!clip) return null
        const asset = assetsById[clip.assetId] || null
        const videoClips = tl.clips.filter(c => c.trackId === 'video')
        const index = videoClips.findIndex(c => c.id === clip.id)
        return h('div', { className: 'dc-inspector' },
          head('film', clip.label || '片段', asset),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '名称' }, h(CommitInput, { value: clip.label, onCommit: v => onCommit([{ type: 'updateClip', clipId: clip.id, label: v }]) })),
            h(Field, { label: t('wb.duration', '时长（秒）') }, h(CommitInput, { value: clip.duration, type: 'number', min: 0.5, max: 60, step: 0.1, onCommit: v => onCommit([{ type: 'updateClip', clipId: clip.id, duration: Number(v) }]) })),
            h(Field, { label: t('wb.sourceStart', '源起点（秒）') }, h(CommitInput, { value: clip.sourceStart || 0, type: 'number', min: 0, max: 3600, step: 0.1, onCommit: v => onCommit([{ type: 'updateClip', clipId: clip.id, sourceStart: Number(v) }]) })),
            h(Field, { label: t('wb.volume', '音量') }, h('input', { type: 'range', min: 0, max: 2, step: 0.05, className: 'dc-range', value: clip.volume === undefined ? 1 : clip.volume, onChange: e => onCommit([{ type: 'updateClip', clipId: clip.id, volume: Number(e.target.value) }]) })),
            h(Field, { label: t('wb.opacity', '不透明度') }, h('input', { type: 'range', min: 0, max: 1, step: 0.05, className: 'dc-range', value: clip.opacity === undefined ? 1 : clip.opacity, onChange: e => onCommit([{ type: 'updateClip', clipId: clip.id, opacity: Number(e.target.value) }]) })),
            h(Field, { label: t('wb.motion', '画面运动') }, h('select', { className: 'dc-select', value: clip.motion || 'none', onChange: e => onCommit([{ type: 'updateClip', clipId: clip.id, motion: e.target.value }]) },
              h('option', { value: 'none' }, '静止'), h('option', { value: 'ken-burns' }, '缓慢推近')))),
          h('div', { className: 'dc-row dc-wrap' },
            h('span', { className: 'dc-small dc-muted' }, t('wb.transition', '淡入转场')),
            h(Switch, { checked: Boolean(clip.transitionIn), onChange: v => onCommit([{ type: 'updateClip', clipId: clip.id, transitionIn: v }]), label: t('wb.transition', '淡入转场') }),
            h('span', { className: 'dc-small dc-muted' }, '淡出'),
            h(Switch, { checked: Boolean(clip.transitionOut), onChange: v => onCommit([{ type: 'updateClip', clipId: clip.id, transitionOut: v }]), label: '淡出' }),
            h('span', { className: 'dc-small dc-muted' }, t('wb.muted', '静音')),
            h(Switch, { checked: Boolean(clip.muted), onChange: v => onCommit([{ type: 'updateClip', clipId: clip.id, muted: v }]), label: t('wb.muted', '静音') })),
          h('div', { className: 'dc-row dc-wrap' },
            h(Button, { size: 'sm', icon: 'scissors', onClick: () => onCommit([{ type: 'splitClip', clipId: clip.id, atTime: time }]) }, t('wb.split', '分割')),
            h(Button, { size: 'sm', icon: 'arrowLeft', disabled: index <= 0, onClick: () => onCommit([{ type: 'moveClip', clipId: clip.id, index: index - 1 }]) }, '前移'),
            h(Button, { size: 'sm', icon: 'arrowRight', disabled: index < 0 || index >= videoClips.length - 1, onClick: () => onCommit([{ type: 'moveClip', clipId: clip.id, index: index + 1 }]) }, '后移'),
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }

      if (selection.type === 'subtitle') {
        const sub = tl.subtitles.find(s => s.id === selection.id)
        if (!sub) return null
        return h('div', { className: 'dc-inspector' },
          head('type', '字幕'),
          h(Field, { label: t('wb.subtitleText', '字幕文案') }, h(CommitInput, { value: sub.text, onCommit: v => onCommit([{ type: 'updateSubtitle', subtitleId: sub.id, text: v }]), multiline: true, rows: 2 })),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '开始（秒）' }, h(CommitInput, { value: sub.start, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateSubtitle', subtitleId: sub.id, start: Number(v) }]) })),
            h(Field, { label: '结束（秒）' }, h(CommitInput, { value: sub.end, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateSubtitle', subtitleId: sub.id, end: Number(v) }]) }))),
          h('div', { className: 'dc-row' },
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }

      if (selection.type === 'overlay') {
        const overlay = tl.overlays.find(o => o.id === selection.id)
        if (!overlay) return null
        return h('div', { className: 'dc-inspector' },
          head('sparkles', '文字动效'),
          h(Field, { label: t('wb.overlayText', '叠层文字') }, h(CommitInput, { value: overlay.text, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, text: v }]), multiline: true, rows: 2 })),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '开始（秒）' }, h(CommitInput, { value: overlay.start, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, start: Number(v) }]) })),
            h(Field, { label: '结束（秒）' }, h(CommitInput, { value: overlay.end, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, end: Number(v) }]) })),
            h(Field, { label: t('wb.fontSize', '字号') }, h(CommitInput, { value: overlay.fontSize || 30, type: 'number', min: 10, max: 120, step: 1, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, fontSize: Number(v) }]) })),
            h(Field, { label: t('wb.color', '颜色') }, h('select', { className: 'dc-select', value: overlay.color || 'white', onChange: e => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, color: e.target.value }]) },
              h('option', { value: 'white' }, '白色'), h('option', { value: '#FFD54A' }, '暖黄'), h('option', { value: '#7DD3FC' }, '天蓝'), h('option', { value: '#FCA5A5' }, '珊瑚红')))),
          h(Field, { label: t('wb.posY', '纵向位置') }, h('input', { type: 'range', min: 0, max: 0.9, step: 0.02, className: 'dc-range', value: overlay.y === undefined ? 0.14 : overlay.y, onChange: e => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, y: Number(e.target.value) }]) })),
          h('div', { className: 'dc-row' },
            h('span', { className: 'dc-small dc-muted' }, '启用'), h(Switch, { checked: overlay.enabled !== false, onChange: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, enabled: v }]), label: '启用' }),
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }

      if (selection.type === 'audio') {
        const track = tl.audioTracks.find(a => a.id === selection.id)
        if (!track) return null
        const asset = assetsById[track.assetId] || null
        return h('div', { className: 'dc-inspector' },
          head('music', asset ? asset.name : '音频', asset),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '开始（秒）' }, h(CommitInput, { value: track.start, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateAudio', audioId: track.id, start: Number(v) }]) })),
            h(Field, { label: '类型' }, h('select', { className: 'dc-select', value: track.kind || 'music', onChange: e => onCommit([{ type: 'updateAudio', audioId: track.id, kind: e.target.value }]) },
              h('option', { value: 'music' }, '配乐'), h('option', { value: 'voice' }, '配音')))),
          h(Field, { label: t('wb.volume', '音量') }, h('input', { type: 'range', min: 0, max: 2, step: 0.05, className: 'dc-range', value: track.volume === undefined ? 0.8 : track.volume, onChange: e => onCommit([{ type: 'updateAudio', audioId: track.id, volume: Number(e.target.value) }]) })),
          h('div', { className: 'dc-row' },
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }
      return h('div', { className: 'dc-inspector' },
        h('div', { className: 'dc-inspector-head' }, h(Icon, { name: 'info', size: 14 }), h('span', { className: 'dc-small dc-bold' }, '所选对象不在时间线上')),
        h('div', { className: 'dc-tiny dc-muted' }, '分镜与资产请在「蓝图」「资产库」中编辑；生成镜头视频后会自动出现在时间线。'))
    }

    function WorkbenchView({ data, t, playback, selection, onSelect, onCommit, onAddRef, canUndo, canRedo, onUndo, onRedo, onOpenAsset, initialShowRendered }) {
      const [showRendered, setShowRendered] = useState(Boolean(initialShowRendered))
      const time = useStore(playback, s => s.time)
      const tl = data.project.timeline
      const duration = useMemo(() => Math.max(1, timelineDuration(tl)), [tl])
      const videoClips = useMemo(() => tl.clips.filter(c => c.trackId === 'video').sort((a, b) => a.start - b.start), [tl.clips])

      const liveRef = useRef({})
      liveRef.current = { selection, time, duration, videoClips, tl, showRendered }

      const togglePlay = () => {
        const st = liveRef.current
        if (st.showRendered) return
        if (playback.store.get().playing) playback.store.set({ playing: false })
        else playback.store.set({ time: st.time >= st.duration - 0.05 ? 0 : st.time, playing: true })
      }
      const removeSelected = () => {
        const sel = liveRef.current.selection
        if (!sel) return
        const op = sel.type === 'subtitle' ? { type: 'removeSubtitle', subtitleId: sel.id }
          : sel.type === 'overlay' ? { type: 'removeOverlay', overlayId: sel.id }
            : sel.type === 'audio' ? { type: 'removeAudio', audioId: sel.id }
              : { type: 'removeClip', clipId: sel.id }
        onCommit([op])
        onSelect(null)
      }
      const splitSelected = () => {
        const sel = liveRef.current.selection
        if (!sel || sel.type !== 'clip') return
        onCommit([{ type: 'splitClip', clipId: sel.id, atTime: liveRef.current.time }])
      }

      useEffect(() => {
        const onKey = (e) => {
          const el = e.target
          const tag = el && el.tagName ? el.tagName.toLowerCase() : ''
          if (tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable)) return
          const st = liveRef.current
          if (e.key === ' ') { e.preventDefault(); togglePlay() }
          else if (e.key === 'Delete' || e.key === 'Backspace') { if (st.selection) { e.preventDefault(); removeSelected() } }
          else if ((e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey) { splitSelected() }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); playback.store.set({ playing: false, time: clamp(st.time - (e.shiftKey ? 1 : 1 / 30), 0, st.duration) }) }
          else if (e.key === 'ArrowRight') { e.preventDefault(); playback.store.set({ playing: false, time: clamp(st.time + (e.shiftKey ? 1 : 1 / 30), 0, st.duration) }) }
          else if (e.key === 'Home') { playback.store.set({ playing: false, time: 0 }) }
          else if (e.key === 'Escape') { onSelect(null) }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [])

      return h('div', { className: 'dc-workbench' },
        h(PreviewMonitor, { data, t, playback, selection, showRendered, onToggleRendered: () => setShowRendered(!showRendered) }),
        h(Timeline, {
          data, t, playback, selection, onSelect, onCommit, onAddRef, canUndo, canRedo, onUndo, onRedo,
          onRebuild: () => onCommit([{ type: 'autoFromShots', overwrite: true }]),
        }),
        h(ElementInspector, { data, t, selection, time, onCommit, onSelect, onOpenAsset }))
    }

// ---- 60-assets.js ----
    // ---- assets & source understanding -----------------------------------------
    function AssetCard({ asset, selected, onOpen, onAddRef, onAddToTimeline, onAnalyze, onDelete }) {
      const kindLabelText = asset.kind === 'video' ? `${(asset.durationSec || 0).toFixed(1)}s` : asset.kind
      return h('div', { className: cls('dc-asset-card', selected && 'selected'), onClick: onOpen },
        h('div', { className: 'dc-asset-thumb' },
          h(MediaView, { asset, height: 96 }),
          h('span', { className: 'dc-asset-kind' }, kindLabelText),
          asset.role ? h('span', { className: 'dc-asset-role' }, asset.role === 'character_anchor' ? '角色锚点' : asset.role === 'scene_anchor' ? '场景基准' : asset.role === 'storyboard' ? '分镜图' : asset.role === 'shot_video' ? '镜头视频' : asset.role) : null),
        h('div', { className: 'dc-asset-body' },
          h('div', { className: 'dc-small dc-bold dc-ellipsis', title: asset.name }, asset.name),
          (asset.analysis && asset.analysis.summary)
            ? h('div', { className: 'dc-tiny dc-muted dc-clamp2' }, asset.analysis.summary)
            : (asset.prompt ? h('div', { className: 'dc-tiny dc-muted dc-clamp2' }, asset.prompt) : null),
          h('div', { className: 'dc-asset-actions', onClick: e => e.stopPropagation() },
            h(IconButton, { icon: 'at', title: '引用到 Agent', size: 'sm', onClick: onAddRef }),
            (asset.kind === 'video' || asset.kind === 'image') ? h(IconButton, { icon: 'plus', title: '加入时间线', size: 'sm', onClick: onAddToTimeline }) : null,
            asset.kind !== 'file' ? h(IconButton, { icon: 'eye', title: '理解素材', size: 'sm', onClick: onAnalyze }) : null,
            h(IconButton, { icon: 'trash', title: '删除', size: 'sm', onClick: onDelete }))))
    }

    function UnderstandingPanel({ asset, t, refresh, onClose, onAddSegment }) {
      const analysis = asset.analysis || {}
      const save = async (patch) => {
        try { await rpc('updateAsset', { assetId: asset.id, patch }); await refresh() } catch (e) { notify(e.message, 'error') }
      }
      const analyze = async () => {
        try { await rpc('analyzeAsset', { assetId: asset.id }); await refresh(); notify('素材理解完成', 'success') } catch (e) { notify(e.message, 'error') }
      }
      const segments = analysis.suggestedSegments || []
      return h('aside', { className: 'dc-asset-panel dc-scroll' },
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          h('span', { className: 'dc-bold' }, t('assets.understanding', '素材理解')),
          h(IconButton, { icon: 'x', title: '关闭', size: 'sm', onClick: onClose })),
        h('div', { className: 'dc-asset-preview' }, h(MediaView, { asset, height: 170 })),
        h(Field, { label: '名称' }, h(CommitInput, { value: asset.name, onCommit: v => save({ name: v }) })),
        h(Field, { label: '标签（逗号分隔）' }, h(CommitInput, { value: (asset.tags || []).join(', '), onCommit: v => save({ tags: v }) })),
        asset.prompt ? h(Field, { label: '生成提示词' }, h('div', { className: 'dc-tiny dc-muted dc-clamp3' }, asset.prompt)) : null,
        h('div', { className: 'dc-row dc-wrap' },
          h(Button, { size: 'sm', icon: 'eye', onClick: analyze }, analysis.summary ? '重新理解' : t('assets.analyze', '理解')),
          (asset.kind === 'video' || asset.kind === 'image')
            ? h(Button, { size: 'sm', icon: 'plus', onClick: () => onAddSegment(asset, null) }, t('assets.addToTimeline', '加入时间线'))
            : null),
        analysis.summary ? h('div', { className: 'dc-card dc-col', style: { gap: 4 } },
          h('span', { className: 'dc-small dc-bold' }, '画面摘要'),
          h('span', { className: 'dc-small' }, analysis.summary),
          (analysis.tags || []).length ? h('div', { className: 'dc-row dc-wrap' }, analysis.tags.map(tag => h(Pill, { key: tag }, tag))) : null) : null,
        analysis.transcript ? h('div', { className: 'dc-card dc-col', style: { gap: 4 } },
          h('span', { className: 'dc-small dc-bold' }, t('assets.transcript', '人声转写')),
          h('span', { className: 'dc-small dc-muted' }, analysis.transcript)) : null,
        segments.length ? h('div', { className: 'dc-card dc-col', style: { gap: 4 } },
          h('span', { className: 'dc-small dc-bold' }, t('assets.highlights', '高光片段')),
          segments.map((seg, i) => h('div', { key: i, className: 'dc-row', style: { justifyContent: 'space-between' } },
            h('span', { className: 'dc-tiny' }, `${Number(seg.start).toFixed(1)}s – ${Number(seg.end).toFixed(1)}s · ${seg.reason || '高光'}`),
            h(Button, { size: 'sm', variant: 'ghost', icon: 'plus', onClick: () => onAddSegment(asset, seg) }, '加入')))) : null,
        (analysis.vlmError || analysis.asrError)
          ? h('div', { className: 'dc-tiny', style: { color: 'var(--dsw-alias-state-error-primary,#dc2626)' } }, `理解提示：${analysis.vlmError || analysis.asrError}`)
          : null)
    }

    function AssetsView({ data, t, refresh, onAddRef, onCommit }) {
      const p = data.project
      const [kind, setKind] = useState('')
      const [query, setQuery] = useState('')
      const [busy, setBusy] = useState(false)
      const [selectedId, setSelectedId] = useState('')
      const [pathDraft, setPathDraft] = useState('')
      const [urlDraft, setUrlDraft] = useState('')
      const fileRef = useRef(null)

      const assets = useMemo(() => data.assets.filter(a => {
        if (kind && a.kind !== kind) return false
        if (!query) return true
        const hay = `${a.name} ${a.prompt} ${(a.tags || []).join(' ')} ${(a.analysis && a.analysis.summary) || ''} ${(a.analysis && a.analysis.transcript) || ''}`.toLowerCase()
        return hay.includes(query.toLowerCase())
      }), [data.assets, kind, query])
      const selected = data.assets.find(a => a.id === selectedId) || null

      const uploadFiles = async (files) => {
        if (!files.length) return
        setBusy(true)
        try {
          for (const file of files) await uploadAssetFile(p.id, file)
          await refresh()
          notify(`已导入 ${files.length} 个素材`, 'success')
        } catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      }
      const importPath = async () => {
        const value = pathDraft.trim()
        if (!value) return
        setPathDraft('')
        try {
          await rpc('importAssetFromPath', { projectId: p.id, filePath: value })
            .catch(() => rpc('importAssetFromFolder', { projectId: p.id, folderPath: value }))
          await refresh()
          notify('导入成功', 'success')
        } catch (e) { notify(e.message, 'error') }
      }
      const importUrl = async () => {
        const value = urlDraft.trim()
        if (!value) return
        setUrlDraft('')
        try {
          await rpc('importAssetFromUrl', { projectId: p.id, url: value })
          await refresh()
          notify('链接素材已下载', 'success')
        } catch (e) { notify(e.message, 'error') }
      }
      const analyzeAll = async () => {
        setBusy(true)
        try { await rpc('startStep', { projectId: p.id, step: 'analyze' }); await refresh(); notify('素材理解任务已启动', 'info') }
        catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      }
      const addToTimeline = (asset, seg) => {
        const op = asset.kind === 'image'
          ? { type: 'addClip', assetId: asset.id, duration: 4 }
          : {
            type: 'addClip', assetId: asset.id,
            sourceStart: seg ? Number(seg.start) || 0 : 0,
            duration: seg ? Math.max(1, Number(seg.end) - Number(seg.start)) : Math.min(asset.durationSec || 8, 10),
          }
        onCommit([op])
        notify('已加入时间线', 'success')
      }

      const dropzone = h('div', {
        className: cls('dc-dropzone', busy && 'busy'),
        onDragOver: (e) => { e.preventDefault() },
        onDrop: (e) => { e.preventDefault(); uploadFiles(Array.from((e.dataTransfer && e.dataTransfer.files) || [])) },
        onClick: () => fileRef.current && fileRef.current.click(),
      },
        h(Icon, { name: 'upload', size: 20 }),
        h('span', { className: 'dc-small' }, busy ? '正在导入素材…' : t('assets.drop', '拖拽文件到此，或点击上传')),
        h('input', { ref: fileRef, type: 'file', multiple: true, style: { display: 'none' }, onChange: (e) => { uploadFiles(Array.from(e.target.files || [])); e.target.value = '' } }))

      const importRow = h('div', { className: 'dc-row dc-wrap' },
        h('div', { className: 'dc-inline-input dc-grow' },
          h(Icon, { name: 'folder', size: 13 }),
          h('input', { className: 'dc-input dc-input-sm', value: pathDraft, placeholder: '本地文件或文件夹路径', onChange: e => setPathDraft(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') importPath() } }),
          h(Button, { size: 'sm', variant: 'ghost', icon: 'plus', disabled: !pathDraft.trim(), onClick: importPath })),
        h('div', { className: 'dc-inline-input dc-grow' },
          h(Icon, { name: 'link', size: 13 }),
          h('input', { className: 'dc-input dc-input-sm', value: urlDraft, placeholder: 'https://… 公网素材链接', onChange: e => setUrlDraft(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') importUrl() } }),
          h(Button, { size: 'sm', variant: 'ghost', icon: 'plus', disabled: !urlDraft.trim(), onClick: importUrl })),
        h(Button, { size: 'sm', icon: 'eye', disabled: busy, onClick: analyzeAll }, t('assets.analyzeAll', '理解全部素材')))

      const filters = h('div', { className: 'dc-row dc-wrap' },
        h(Segmented, {
          size: 'sm', value: kind, onChange: setKind,
          options: [
            { value: '', label: `${t('assets.all', '全部')} ${data.assets.length}` },
            { value: 'video', label: t('assets.video', '视频') },
            { value: 'image', label: t('assets.image', '图片') },
            { value: 'audio', label: t('assets.audio', '音频') },
          ],
        }),
        h('div', { className: 'dc-inline-input dc-grow' },
          h(Icon, { name: 'search', size: 13 }),
          h('input', { className: 'dc-input dc-input-sm', value: query, placeholder: t('assets.search', '检索名称、标签、摘要或人声'), onChange: e => setQuery(e.target.value) })),
        h('span', { className: 'dc-tiny dc-muted' }, `${assets.length} 项`))

      return h('div', { className: 'dc-assets' },
        h('div', { className: 'dc-assets-main dc-scroll' },
          h('div', { className: 'dc-col' }, dropzone, importRow, filters,
            assets.length
              ? h('div', { className: 'dc-asset-grid' },
                assets.map(asset => h(AssetCard, {
                  key: asset.id, asset, selected: selectedId === asset.id,
                  onOpen: () => setSelectedId(asset.id === selectedId ? '' : asset.id),
                  onAddRef: () => onAddRef({ type: 'asset', id: asset.id, label: `@${String(asset.name).slice(0, 12)}` }),
                  onAddToTimeline: () => addToTimeline(asset, null),
                  onAnalyze: async () => { try { await rpc('analyzeAsset', { assetId: asset.id }); await refresh() } catch (e) { notify(e.message, 'error') } },
                  onDelete: async () => { try { await rpc('deleteAsset', { projectId: p.id, assetId: asset.id }); if (selectedId === asset.id) setSelectedId(''); await refresh() } catch (e) { notify(e.message, 'error') } },
                })))
              : h(EmptyState, { icon: 'image', title: t('assets.none', '没有匹配的素材'), description: '上传视频、图片或音频素材；生成的分镜图与镜头视频也会出现在这里。' }))),
        selected ? h(UnderstandingPanel, { asset: selected, t, refresh, onClose: () => setSelectedId(''), onAddSegment: addToTimeline }) : null)
    }

// ---- 70-agent.js ----
    // ---- right rail: Agent dock, decision tray, production cards, tasks --------
    function AgentDock({ data, t, health, refresh, contextRefs, onAddRef, onRemoveRef, live }) {
      const p = data.project
      const [input, setInput] = useState('')
      const [mentionOpen, setMentionOpen] = useState(false)
      const [sending, setSending] = useState(false)
      const endRef = useRef(null)
      const chat = data.chat || []
      const jobs = data.jobs || []
      const running = jobs.some(j => j.type === 'agent_chat' && (j.status === 'running' || j.status === 'queued'))
      const modelDetail = (health && health.models && health.models.llm && health.models.llm.detail) || 'DSH 默认模型'

      useEffect(() => {
        if (endRef.current && endRef.current.scrollIntoView) endRef.current.scrollIntoView({ behavior: 'smooth' })
      }, [chat.length, live && live.text])

      const send = async (text) => {
        const msg = String(text === undefined ? input : text).trim()
        if (!msg || running) return
        setInput('')
        setMentionOpen(false)
        setSending(true)
        try {
          await rpc('startAgentChat', { projectId: p.id, message: msg, contextRefs })
          await refresh()
        } catch (e) { notify(e.message, 'error') } finally { setSending(false) }
      }
      const stop = async () => {
        for (const job of jobs.filter(j => j.type === 'agent_chat' && (j.status === 'running' || j.status === 'queued'))) {
          try { await rpc('cancelJob', { jobId: job.id }) } catch (e) { notify(e.message, 'error') }
        }
        refresh()
      }

      const mentions = useMemo(() => [
        ...p.storyboard.map(s => ({ type: 'shot', id: s.id, label: `@#${s.index} ${s.title}` })),
        ...data.assets.slice(0, 20).map(a => ({ type: 'asset', id: a.id, label: `@${a.name}` })),
        ...p.timeline.clips.slice(0, 20).map(c => ({ type: 'clip', id: c.id, label: `@片段 ${c.label}` })),
        ...p.timeline.subtitles.slice(0, 20).map(s => ({ type: 'subtitle', id: s.id, label: `@字幕 ${String(s.text).slice(0, 12)}` })),
      ], [p.storyboard, data.assets, p.timeline.clips, p.timeline.subtitles])

      const hasScript = Boolean(p.script.episodes.length || (p.script.scriptText || '').trim())
      const quickPrompts = !hasScript
        ? ['帮我写 3 集悬疑短剧剧本，女主逆袭复仇', '先给我故事梗概和角色设定']
        : !data.scriptAllowed
          ? ['润色第一集剧本，让冲突更密集', '把剧本拆成分镜并设计每个镜头提示词']
          : p.storyboard.some(s => !s.videoAssetId)
            ? ['为所有分镜生成视频', '只把第二段字幕改得更口语化']
            : ['检查时间线节奏并给出优化建议', '从素材里挑出最精彩的高光片段剪成 60 秒']

      const liveSteps = (live && live.steps) || []
      return h('div', { className: 'dc-agent' },
        h('div', { className: 'dc-agent-head' },
          h(Icon, { name: 'sparkles', size: 14 }),
          h('span', { className: 'dc-small dc-bold' }, t('agent.title', 'Agent 协作')),
          h('span', { className: 'dc-spacer' }),
          h('span', { className: 'dc-tiny dc-muted dc-ellipsis', style: { maxWidth: 150 }, title: modelDetail }, modelDetail)),
        h('div', { className: 'dc-agent-feed dc-scroll' },
          !chat.length && !(live && live.running) ? h('div', { className: 'dc-agent-welcome' },
            h('div', { className: 'dc-small dc-muted' }, '用自然语言指挥创作。选中的片段、字幕、分镜与资产会自动关联到对话。'),
            quickPrompts.map(q => h('button', { key: q, type: 'button', className: 'dc-quick-prompt', onClick: () => send(q) }, q))) : null,
          chat.map((m, i) => h('div', {
            key: i, className: cls('dc-bubble', m.role === 'user' ? 'dc-bubble-user' : '', m.error && 'dc-bubble-error'),
          },
            m.content,
            (m.toolLog || []).length ? h('div', { className: 'dc-row dc-wrap', style: { marginTop: 6 } },
              m.toolLog.map((step, j) => h('span', { key: j, className: cls('dc-pill', step.ok ? 'dc-pill-green' : 'dc-pill-red') }, `${step.ok ? '✓' : '×'} ${String(step.name).replace('creator_', '')}`))) : null)),
          live && live.running ? h('div', { className: 'dc-agent-live' },
            h('div', { className: 'dc-row' },
              h(Spinner),
              h('span', { className: 'dc-small dc-bold' }, t('agent.working', 'Agent 正在执行')),
              h('span', { className: 'dc-spacer' }),
              h(Button, { size: 'sm', icon: 'stop', onClick: stop }, t('agent.stop', '停止'))),
            liveSteps.length ? h('div', { className: 'dc-row dc-wrap' },
              liveSteps.map((step, i) => h('span', { key: i, className: cls('dc-pill', step.ok ? 'dc-pill-green' : 'dc-pill-red') }, `${step.ok ? '✓' : '×'} ${String(step.name).replace('creator_', '')}`))) : null,
            live.text ? h('div', { className: 'dc-bubble' }, live.text, h('span', { className: 'dc-caret' })) : null) : null,
          running && !(live && live.running) ? h('div', { className: 'dc-row dc-small dc-muted' }, h(Spinner), h('span', null, 'Agent 任务运行中…'), h('span', { className: 'dc-spacer' }), h(Button, { size: 'sm', icon: 'stop', onClick: stop }, t('agent.stop', '停止'))) : null,
          h('div', { ref: endRef })),
        contextRefs.length ? h('div', { className: 'dc-row dc-wrap', style: { gap: 4 } },
          contextRefs.map((ref, i) => h('span', { key: `${ref.type}_${ref.id || i}`, className: 'dc-chip', title: ref.label },
            h(Icon, { name: ref.type === 'range' ? 'clock' : ref.type === 'text' ? 'type' : ref.type === 'shot' ? 'film' : ref.type === 'asset' ? 'image' : 'layers', size: 12 }),
            h('span', { className: 'dc-ellipsis', style: { maxWidth: 150 } }, ref.label || ref.type),
            h('button', { type: 'button', className: 'dc-chip-x', title: '移除', onClick: () => onRemoveRef(i) }, '×')))) : null,
        h('div', { className: 'dc-agent-input' },
          mentionOpen ? h('div', { className: 'dc-mention-menu' },
            mentions.map(m => h('div', {
              key: `${m.type}_${m.id}`, className: 'dc-mention-item', onClick: () => { onAddRef(m); setMentionOpen(false); setInput(v => v.replace(/@$/, '')) },
            }, m.label))) : null,
          h('div', { className: 'dc-row', style: { alignItems: 'flex-end' } },
            h(IconButton, { icon: 'at', title: '@ 引用项目对象', active: mentionOpen, onClick: () => setMentionOpen(!mentionOpen) }),
            h('textarea', {
              className: 'dc-textarea dc-grow', style: { minHeight: 52, maxHeight: 150 }, rows: 2, value: input,
              placeholder: t('agent.placeholder', '输入修改意图，@ 引用对象，Enter 发送（Shift+Enter 换行）'),
              onChange: (e) => { setInput(e.target.value); setMentionOpen(e.target.value.endsWith('@')) },
              onKeyDown: (e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
                else if (e.key === 'Escape') setMentionOpen(false)
              },
            }),
            h(Button, { variant: 'primary', icon: 'send', title: t('agent.send', '发送'), disabled: running || sending || !input.trim(), onClick: () => send() }))))
    }

    function DecisionTray({ data, t, refresh, onJump }) {
      const p = data.project
      const [feedbackId, setFeedbackId] = useState('')
      const [feedback, setFeedback] = useState('')
      const reviews = data.reviews || []
      const pending = reviews.filter(r => r.status === 'pending')

      const decide = async (ids, decision, note) => {
        try {
          await rpc('reviewDecision', { projectId: p.id, reviewIds: ids, decision, feedback: note || '' })
          await refresh()
        } catch (e) { notify(e.message, 'error') }
      }
      const undoWithFeedback = async (review) => {
        const note = feedback.trim()
        if (!note) { notify('请先填写撤销原因', 'error'); return }
        await decide([review.id], 'undo', note)
        try {
          await rpc('startAgentChat', { projectId: p.id, message: `我撤销了「${review.title}」。原因：${note}。请按此改进后重新提交。`, contextRefs: [] })
          await refresh()
        } catch (e) { notify(e.message, 'error') }
        setFeedbackId('')
        setFeedback('')
      }

      const head = pending.length ? h('div', { className: 'dc-row' },
        h(Button, { size: 'sm', variant: 'primary', icon: 'check', className: 'dc-grow', onClick: () => decide(pending.map(r => r.id), 'keep') }, `${t('agent.keepAll', '全部保留')}（${pending.length}）`),
        h(Button, { size: 'sm', icon: 'undo', className: 'dc-grow', onClick: () => decide(pending.map(r => r.id), 'undo') }, t('agent.undoAll', '全部撤销'))) : null

      const card = (r) => h('div', { key: r.id, className: cls('dc-review-card', r.status !== 'pending' && 'resolved') },
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          h('span', { className: 'dc-small dc-bold dc-ellipsis', title: r.title }, r.title),
          h(Pill, { tone: r.status === 'pending' ? 'amber' : r.status === 'kept' ? 'green' : 'red' }, r.status === 'pending' ? t('agent.pending', '待审阅') : r.status === 'kept' ? t('agent.kept', '已保留') : t('agent.undone', '已撤销'))),
        r.summary ? h('div', { className: 'dc-tiny dc-muted' }, r.summary) : null,
        r.kind === 'media' && r.asset && r.asset.url
          ? h('div', { className: 'dc-review-media' },
            r.asset.kind === 'video'
              ? h('video', { src: r.asset.url, controls: true, style: { width: '100%', borderRadius: 6, maxHeight: 180, background: '#000' } })
              : h('img', { src: r.asset.url, alt: r.title, style: { width: '100%', borderRadius: 6, maxHeight: 180, objectFit: 'contain', background: '#0b0f17' } }))
          : null,
        r.kind === 'text' ? h('div', { className: 'dc-col', style: { gap: 4, marginTop: 4 } },
          h('span', { className: 'dc-tiny dc-muted' }, '修改前'),
          h('div', { className: 'dc-diff-pre' }, String(r.beforeText || '（空）').slice(0, 1200)),
          h('span', { className: 'dc-tiny dc-muted' }, '修改后'),
          h('div', { className: 'dc-diff-pre dc-diff-after' }, String(r.afterText || '（空）').slice(0, 1200))) : null,
        r.feedback ? h('div', { className: 'dc-tiny dc-muted' }, `撤销原因：${r.feedback}`) : null,
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between', marginTop: 6 } },
          h('button', { type: 'button', className: 'dc-link-btn', onClick: () => onJump(r.locator) }, t('agent.viewOriginal', '查看原文位置')),
          r.status === 'pending' ? h('div', { className: 'dc-row' },
            h(Button, { size: 'sm', icon: 'undo', onClick: () => decide([r.id], 'undo') }, t('agent.undo', '撤销')),
            h(Button, { size: 'sm', variant: 'primary', icon: 'check', onClick: () => decide([r.id], 'keep') }, t('agent.keep', '保留'))) : null),
        r.status === 'pending' && feedbackId === r.id ? h('div', { className: 'dc-col', style: { marginTop: 6 } },
          h('textarea', { className: 'dc-textarea', rows: 2, value: feedback, placeholder: '说明撤销原因，Agent 会据此改进后重新提交', onChange: e => setFeedback(e.target.value) }),
          h('div', { className: 'dc-row', style: { justifyContent: 'flex-end' } },
            h(Button, { size: 'sm', onClick: () => { setFeedbackId(''); setFeedback('') } }, '取消'),
            h(Button, { size: 'sm', variant: 'warn', onClick: () => undoWithFeedback(r) }, '撤销并反馈'))) : null,
        r.status === 'pending' && feedbackId !== r.id ? h('button', { type: 'button', className: 'dc-link-btn', onClick: () => setFeedbackId(r.id) }, t('agent.undoWithFeedback', '撤销并反馈')) : null)

      return h('div', { className: 'dc-tray dc-scroll' },
        head,
        reviews.length ? reviews.map(card) : h(EmptyState, { icon: 'eye', title: '决策托盘为空', description: t('agent.trayEmpty', 'Agent 生成的媒体与修改的文本会进入这里，由你决定保留或撤销；你手动编辑的内容直接生效。') }))
    }

    function ConfirmationCard({ card, t, onDecide, busy }) {
      const [expanded, setExpanded] = useState(false)
      return h('div', { className: 'dc-confirm-card' },
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
          h('span', { className: 'dc-small dc-bold' }, `💰 ${card.title}`),
          h(Pill, { tone: 'amber' }, `${t('agent.estimate', '预估')} ${fmtMoney(card.totalCny, card.currency)}`)),
        h('div', { className: 'dc-confirm-items' },
          card.items.map((item, i) => h('div', { key: i, className: 'dc-confirm-item' },
            h('span', { className: 'dc-small dc-ellipsis', style: { flex: 1 }, title: item.label }, item.label),
            h('span', { className: 'dc-tiny dc-muted' }, item.model),
            h('span', { className: 'dc-tiny dc-bold' }, fmtMoney((item.estimatedCost || {}).totalCny || 0, card.currency))))),
        expanded ? h('pre', { className: 'dc-diff-pre' }, JSON.stringify(card.items.map(i => ({ label: i.label, model: i.model, params: i.params })), null, 2)) : null,
        h('div', { className: 'dc-tiny dc-muted' }, t('agent.costNote', '费用为按模型公开单价的本地参考估算，实际以服务商账单为准。只有点击「继续」才会提交计费任务。')),
        h('div', { className: 'dc-row', style: { justifyContent: 'space-between', marginTop: 6 } },
          h('button', { type: 'button', className: 'dc-link-btn', onClick: () => setExpanded(!expanded) }, expanded ? '收起参数' : '查看参数'),
          h('div', { className: 'dc-row' },
            h(Button, { size: 'sm', disabled: busy, onClick: () => onDecide(card.id, 'cancel') }, t('agent.cancel', '取消')),
            h(Button, { size: 'sm', variant: 'warn', icon: 'check', disabled: busy, onClick: () => onDecide(card.id, 'approve') }, t('agent.continue', '继续')))))
    }

    function TaskQueue({ data, t, refresh }) {
      const p = data.project
      const jobs = data.jobs || []
      const renders = data.renders || []
      const cancel = async (jobId) => { try { await rpc('cancelJob', { jobId }); await refresh() } catch (e) { notify(e.message, 'error') } }
      const exportProject = async () => {
        try { const r = await rpc('exportProject', { projectId: p.id }); window.open(r.url, '_blank') } catch (e) { notify(e.message, 'error') }
      }
      const saveTemplate = async () => { try { await rpc('saveAsTemplate', { projectId: p.id }); notify('已保存为自定义模板', 'success') } catch (e) { notify(e.message, 'error') } }
      const removeRender = async (renderId) => { try { await rpc('deleteRender', { projectId: p.id, renderId }); await refresh() } catch (e) { notify(e.message, 'error') } }

      return h('div', { className: 'dc-tasks dc-scroll' },
        renders.length ? h('div', { className: 'dc-col', style: { gap: 6 } },
          h('div', { className: 'dc-section-title' }, t('agent.renders', '成片与导出')),
          renders.slice(0, 5).map(r => h('div', { key: r.id, className: 'dc-card dc-col', style: { gap: 4, padding: 9 } },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
              h('span', { className: 'dc-small dc-bold dc-ellipsis' }, r.title),
              h(Pill, { tone: r.status === 'done' ? 'green' : r.status === 'error' ? 'red' : 'amber' }, r.status === 'done' ? '完成' : r.status === 'error' ? '失败' : r.status === 'cancelled' ? '已取消' : '进行中')),
            h('span', { className: 'dc-tiny dc-muted' }, `${fmtDate(r.createdAt)}${r.durationSec ? ` · ${r.durationSec.toFixed(1)}s · ${r.width}×${r.height}` : ''}`),
            r.error ? h('span', { className: 'dc-tiny', style: { color: 'var(--dsw-alias-state-error-primary,#dc2626)' } }, r.error) : null,
            r.status === 'done' ? h('div', { className: 'dc-row dc-wrap' },
              h('a', { className: 'dc-btn dc-btn-sm dc-btn-primary', href: `${r.url}?download=1`, download: true }, t('agent.downloadMp4', '下载 MP4')),
              r.srtUrl ? h('a', { className: 'dc-btn dc-btn-sm', href: `${r.srtUrl}?download=1`, download: true }, t('agent.downloadSrt', '下载 SRT')) : null,
              h(IconButton, { icon: 'trash', title: '删除成片记录', size: 'sm', onClick: () => removeRender(r.id) })) : null))) : null,
        h('div', { className: 'dc-row dc-wrap' },
          h(Button, { size: 'sm', icon: 'download', onClick: exportProject }, t('agent.export', '导出工程包')),
          h(Button, { size: 'sm', icon: 'save', onClick: saveTemplate }, t('agent.saveTemplate', '另存为模板'))),
        h('div', { className: 'dc-section-title' }, `${t('agent.jobs', '后台任务')}（${jobs.length}）`),
        jobs.length
          ? jobs.slice(0, 30).map(job => h('div', { key: job.id, className: 'dc-card dc-col', style: { gap: 4, padding: 9 } },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
              h('span', { className: 'dc-small dc-bold dc-ellipsis', title: job.label }, job.label),
              h(Pill, { tone: job.status === 'done' ? 'green' : job.status === 'error' ? 'red' : job.status === 'running' ? 'blue' : 'neutral' },
                job.status === 'running' ? `${job.progress || 0}%` : job.status === 'done' ? '完成' : job.status === 'error' ? '失败' : job.status === 'cancelled' ? '已取消' : job.status)),
            h(ProgressBar, { value: job.progress || 0, indeterminate: job.status === 'running' && !job.progress }),
            h('span', { className: 'dc-tiny dc-muted' }, job.error || job.stage || ''),
            (job.status === 'running' || job.status === 'queued')
              ? h('div', { className: 'dc-row', style: { justifyContent: 'flex-end' } }, h(Button, { size: 'sm', icon: 'stop', onClick: () => cancel(job.id) }, t('agent.stop', '停止')))
              : null))
          : h('div', { className: 'dc-tiny dc-muted' }, '暂无任务'))
    }

    function RightRail({ data, t, health, refresh, contextRefs, onAddRef, onRemoveRef, live, onJump, initialTab }) {
      const [tab, setTab] = useState(initialTab || 'agent')
      const [busy, setBusy] = useState(false)
      const pendingReviews = (data.reviews || []).filter(r => r.status === 'pending').length
      const pendingCards = (data.confirmations || []).filter(c => c.status === 'pending')
      const runningJobs = (data.jobs || []).filter(j => j.status === 'running' || j.status === 'queued').length

      const decide = async (cardId, decision) => {
        setBusy(true)
        try {
          await rpc('decideConfirmation', { confirmationId: cardId, decision })
          await refresh()
          notify(decision === 'approve' ? '已确认并提交生产任务' : '已取消本次生产', decision === 'approve' ? 'success' : 'info')
        } catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      }

      return h('div', { className: 'dc-rail' },
        pendingCards.length
          ? h('div', { className: 'dc-rail-confirms dc-scroll' },
            pendingCards.map(card => h(ConfirmationCard, { key: card.id, card, t, busy, onDecide: decide })))
          : null,
        h(Tabs, {
          value: tab, onChange: setTab,
          tabs: [
            { value: 'agent', label: t('agent.title', 'Agent 协作'), icon: 'message', badge: live && live.running ? '…' : '', badgeTone: 'blue' },
            { value: 'review', label: t('agent.review', '审阅'), icon: 'eye', badge: pendingReviews || '', badgeTone: 'amber' },
            { value: 'tasks', label: t('agent.tasks', '任务'), icon: 'clock', badge: runningJobs || '', badgeTone: 'blue' },
          ],
        }),
        h('div', { className: 'dc-rail-body' },
          tab === 'agent' ? h(AgentDock, { data, t, health, refresh, contextRefs, onAddRef, onRemoveRef, live }) : null,
          tab === 'review' ? h(DecisionTray, { data, t, refresh, onJump }) : null,
          tab === 'tasks' ? h(TaskQueue, { data, t, refresh }) : null))
    }

// ---- 80-modals.js ----
    // ---- model settings, shortcuts, final cut ---------------------------------
    const PROFILE_DEFAULTS = {
      image: { protocol: 'dashscope', model: 'wan2.5-t2i-preview', baseUrl: '' },
      video: { protocol: 'dashscope', model: 'wan3.0-video', baseUrl: '' },
      vlm: { protocol: 'openai-compatible', model: 'qwen-vl-max', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
      asr: { protocol: 'dashscope', model: 'qwen3-asr-flash', baseUrl: '' },
      tts: { protocol: 'dashscope', model: 'qwen-tts', baseUrl: '' },
      llm: { protocol: 'dsh-llm', model: '', baseUrl: '' },
    }
    const PROTOCOLS = ['dashscope', 'openai-compatible', 'openai', 'volcengine', 'ark', 'gemini', 'minimax']
    const PROFILE_KINDS = ['image', 'video', 'vlm', 'asr', 'tts', 'llm']

    function ModelConfigModal({ health, onSaved, onClose }) {
      const [cfg, setCfg] = useState(() => cloneJson(health.settings) || {})
      const [tab, setTab] = useState('profiles')
      const [matrix, setMatrix] = useState(null)
      const [models, setModels] = useState([])
      const [saving, setSaving] = useState(false)

      useEffect(() => { rpc('capabilityMatrix').then(setMatrix).catch(() => {}) }, [])
      useEffect(() => {
        if (!cfg.llmProvider) { setModels([]); return }
        rpc('listLlmModels', { provider: cfg.llmProvider })
          .then(r => setModels(Array.isArray(r) ? r : (r.models || [])))
          .catch(() => setModels([]))
      }, [cfg.llmProvider])

      const setF = (key, value) => setCfg(prev => ({ ...prev, [key]: value }))
      const profiles = cfg.profiles || []
      const setProfile = (index, key, value) => {
        const next = [...profiles]
        next[index] = { ...next[index], [key]: value }
        setF('profiles', next)
      }
      const addProfile = (kind) => setF('profiles', [...profiles, { id: uid('mp'), kind, name: `${kind}-${profiles.length + 1}`, apiKeyEnv: '', ...PROFILE_DEFAULTS[kind] }])
      const save = async () => {
        setSaving(true)
        try {
          await rpc('saveSettings', { patch: cfg })
          notify('模型配置已保存', 'success')
          onSaved()
          onClose()
        } catch (e) { notify(e.message, 'error') } finally { setSaving(false) }
      }

      const profilesTab = () => h('div', { className: 'dc-col' },
        h('div', { className: 'dc-card dc-col' },
          h('span', { className: 'dc-bold dc-small' }, 'LLM 大脑（默认直接复用 DSH 已配置的模型）'),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: 'DSH LLM 提供商' },
              h('select', { className: 'dc-select', value: cfg.llmProvider || '', onChange: e => setF('llmProvider', e.target.value) },
                h('option', { value: '' }, '（自动：DSH 默认模型）'),
                (health.llmProviders || []).map(p => h('option', { key: p.id, value: p.id }, p.name || p.id)))),
            h(Field, { label: 'LLM 模型 ID' },
              models.length
                ? h('select', { className: 'dc-select', value: cfg.llmModel || '', onChange: e => setF('llmModel', e.target.value) },
                  h('option', { value: '' }, '（使用提供商默认）'),
                  models.map(m => h('option', { key: m.id, value: m.id }, m.name || m.id)))
                : h('input', { className: 'dc-input', value: cfg.llmModel || '', placeholder: '如 deepseek-chat', onChange: e => setF('llmModel', e.target.value) })),
            h(Field, { label: '或自定义 OpenAI 兼容 Base URL（优先）' },
              h('input', { className: 'dc-input', value: cfg.llmBaseUrl || '', placeholder: 'https://api.openai.com/v1', onChange: e => setF('llmBaseUrl', e.target.value) })),
            h(Field, { label: '自定义 Base URL 的 API Key 环境变量名' },
              h('input', { className: 'dc-input', value: cfg.llmApiKeyEnv || '', placeholder: 'OPENAI_API_KEY / DASHSCOPE_API_KEY', onChange: e => setF('llmApiKeyEnv', e.target.value) })))),
        h('div', { className: 'dc-card dc-col' },
          h('div', { className: 'dc-row dc-wrap', style: { justifyContent: 'space-between' } },
            h('span', { className: 'dc-bold dc-small' }, `生成与理解模型配置（${profiles.length}）`),
            h('div', { className: 'dc-row dc-wrap' },
              PROFILE_KINDS.map(kind => h(Button, { key: kind, size: 'sm', icon: 'plus', onClick: () => addProfile(kind) }, kind.toUpperCase())))),
          !profiles.length ? h('div', { className: 'dc-small dc-muted' }, '尚未添加图片/视频等生成模型。点击上方按钮添加；API Key 通过环境变量名引用（如 DASHSCOPE_API_KEY、ARK_API_KEY、OPENAI_API_KEY），不会写入配置文件。') : null,
          profiles.map((profile, index) => h('div', { key: profile.id || index, className: 'dc-profile-card' },
            h('div', { className: 'dc-row dc-wrap' },
              h('select', { className: 'dc-select', style: { width: 86 }, value: profile.kind, onChange: e => setProfile(index, 'kind', e.target.value) },
                PROFILE_KINDS.map(k => h('option', { key: k, value: k }, k.toUpperCase()))),
              h('select', { className: 'dc-select', style: { width: 160 }, value: profile.protocol, onChange: e => setProfile(index, 'protocol', e.target.value) },
                PROTOCOLS.map(k => h('option', { key: k, value: k }, k))),
              h('input', { className: 'dc-input dc-grow', style: { minWidth: 150 }, value: profile.model || '', placeholder: '精确模型 ID（如 wan3.0-video）', onChange: e => setProfile(index, 'model', e.target.value) }),
              h(IconButton, { icon: 'trash', title: '删除配置', size: 'sm', onClick: () => setF('profiles', profiles.filter((_, i) => i !== index)) })),
            h('div', { className: 'dc-row dc-wrap' },
              h('input', { className: 'dc-input dc-grow', style: { minWidth: 210 }, value: profile.baseUrl || '', placeholder: 'Base URL（留空使用官方默认端点）', onChange: e => setProfile(index, 'baseUrl', e.target.value) }),
              h('input', { className: 'dc-input', style: { width: 190 }, value: profile.apiKeyEnv || '', placeholder: 'Key 环境变量（如 DASHSCOPE_API_KEY）', onChange: e => setProfile(index, 'apiKeyEnv', e.target.value) }),
              h('input', { className: 'dc-input', style: { width: 110 }, type: 'number', step: 0.05, value: profile.unitPriceCny === undefined ? '' : profile.unitPriceCny, placeholder: '参考单价(¥)', onChange: e => setProfile(index, 'unitPriceCny', e.target.value === '' ? undefined : Number(e.target.value)) }),
              profile.kind === 'tts' ? h('input', { className: 'dc-input', style: { width: 96 }, value: profile.voice || '', placeholder: '音色', onChange: e => setProfile(index, 'voice', e.target.value) }) : null)))),
        h('div', { className: 'dc-card dc-col' },
          h('span', { className: 'dc-bold dc-small' }, '默认使用哪个配置'),
          h('div', { className: 'dc-form-grid' },
            ['image', 'video', 'vlm', 'asr', 'tts'].map(kind => {
              const key = `${kind}ProfileId`
              const options = profiles.filter(p => p.kind === kind || (kind === 'vlm' && p.kind === 'llm'))
              return h(Field, { key: kind, label: `默认 ${kind.toUpperCase()}` },
                h('select', { className: 'dc-select', value: cfg[key] || '', onChange: e => setF(key, e.target.value) },
                  h('option', { value: '' }, options.length ? `（首个可用 ${kind.toUpperCase()}）` : '未配置'),
                  options.map(p => h('option', { key: p.id, value: p.id }, `${p.name || p.model}（${p.model}）`))))
            }))))

      const matrixTab = () => {
        if (!matrix) return h(Skeleton, { lines: 6 })
        const headers = ['模型', '协议', '模式', '时长（秒）', '分辨率', '画幅', '参考图上限']
        return h('div', { className: 'dc-col' },
          h('div', { className: 'dc-tiny dc-muted' }, `R2V 参考图顺序固定为 ${matrix.r2vReferenceOrder.join(' → ')}；建单前按精确模型校验模式、时长、分辨率、画幅与参考图数量。`),
          h('div', { className: 'dc-table-wrap' },
            h('table', { className: 'dc-table' },
              h('thead', null, h('tr', null, headers.map(c => h('th', { key: c }, c)))),
              h('tbody', null, matrix.video.map((row, i) => h('tr', { key: i },
                h('td', null, h('span', { className: 'dc-small dc-bold' }, row.label), h('div', { className: 'dc-tiny dc-muted' }, row.match)),
                h('td', null, row.protocols.join(' / ')),
                h('td', null, row.modes.join(' / ')),
                h('td', null, row.durations ? row.durations.join(', ') : `${row.minDuration || 1}–${row.maxDuration || 30}`),
                h('td', null, row.resolutions ? row.resolutions.join(' / ') : '不限'),
                h('td', null, row.ratios ? row.ratios.join(' / ') : '不限'),
                h('td', null, String(row.maxRefImages))))))),
          h('div', { className: 'dc-card dc-col', style: { gap: 6 } },
            h('span', { className: 'dc-small dc-bold' }, '参考单价（仅用于本地费用估算）'),
            h('div', { className: 'dc-row dc-wrap' },
              Object.entries(matrix.priceTable || {}).map(([key, value]) => h(Pill, { key }, `${key} · ¥${value.cny}/${value.unit === 'second' ? '秒' : '张'}`)))),
          h('div', { className: 'dc-tiny dc-muted' }, '字幕默认：透明背景、无衬线字体、轻微描边与阴影，不自动添加气泡、底板、边框或表情。'))
      }

      const advancedTab = () => h('div', { className: 'dc-col' },
        h('div', { className: 'dc-card dc-col' },
          h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
            h('div', { className: 'dc-col', style: { gap: 1 } },
              h('span', { className: 'dc-bold dc-small' }, '生产确认卡（付费图片/视频前确认费用）'),
              h('span', { className: 'dc-tiny dc-muted' }, '开启后，付费生成须点击「继续」才提交计费任务；关闭则直接执行')),
            h(Switch, { checked: cfg.requireProductionConfirmation !== false, onChange: v => setF('requireProductionConfirmation', v), label: '生产确认卡' })),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: 'ffmpeg 可执行文件路径', hint: '留空用系统 PATH' },
              h('input', { className: 'dc-input', value: cfg.ffmpegPath || '', placeholder: 'ffmpeg', onChange: e => setF('ffmpegPath', e.target.value) })),
            h(Field, { label: '上下文窗口 Token 预算', hint: '超限自动降级内联媒体' },
              h('input', { className: 'dc-input', type: 'number', value: cfg.contextWindowTokens || 131072, onChange: e => setF('contextWindowTokens', Number(e.target.value)) })),
            h(Field, { label: '单条消息内联媒体预算占比' },
              h('input', { className: 'dc-input', type: 'number', min: 0.05, max: 1, step: 0.05, value: cfg.mediaClampRatio === undefined ? 0.5 : cfg.mediaClampRatio, onChange: e => setF('mediaClampRatio', Number(e.target.value)) })),
            h('div', { className: 'dc-row', style: { alignSelf: 'end' } },
              h('span', { className: 'dc-small' }, '超限时降级媒体观察块'),
              h(Switch, { checked: cfg.mediaObservationDegradeEnabled !== false, onChange: v => setF('mediaObservationDegradeEnabled', v), label: '降级媒体' })))),
        h('div', { className: 'dc-tiny dc-muted' }, `数据目录：${(health && health.dataDir) || '~/.dsh/creator'} · 项目媒体、成片与工程包都保存在这里。`))

      return h(Modal, {
        title: '模型配置与生产能力', subtitle: 'LLM 默认复用 DSH 模型；图片/视频/ASR/TTS 通过环境变量名引用密钥', onClose, width: 940,
        footer: [
          h(Button, { key: 'c', onClick: onClose }, '取消'),
          h(Button, { key: 's', variant: 'primary', icon: 'save', loading: saving, onClick: save }, '保存配置'),
        ],
      },
        h('div', { className: 'dc-row dc-wrap', style: { justifyContent: 'space-between' } },
          h(ModelBadges, { health }),
          h(Tabs, {
            value: tab, onChange: setTab,
            tabs: [
              { value: 'profiles', label: '生成与理解模型', icon: 'settings' },
              { value: 'matrix', label: '模型能力矩阵', icon: 'grid' },
              { value: 'advanced', label: '高级', icon: 'layers' },
            ],
          })),
        tab === 'profiles' ? profilesTab() : tab === 'matrix' ? matrixTab() : advancedTab())
    }

    function ShortcutsModal({ onClose }) {
      const rows = [
        ['空格', '播放 / 暂停预览'], ['← / →', '逐帧移动播放头'], ['Shift + ← / →', '移动 1 秒'], ['Home', '回到开头'],
        ['S', '在播放头处分割所选片段'], ['Delete', '删除所选时间线元素'], ['Esc', '取消选择'],
        ['Ctrl / ⌘ + Z', '撤销时间线修改'], ['Ctrl / ⌘ + Shift + Z', '重做'], ['Ctrl / ⌘ + Enter', '首页发送创作目标'],
      ]
      return h(Modal, { title: '键盘快捷键', subtitle: '在工作台中操作（输入框聚焦时不生效）', onClose, width: 460 },
        h('div', { className: 'dc-shortcuts' },
          rows.map(([keys, label]) => h('div', { key: keys, className: 'dc-shortcut-row' },
            h('span', { className: 'dc-small' }, label),
            h('kbd', { className: 'dc-kbd' }, keys)))))
    }

    function FinalCutView({ data, t, refresh }) {
      const p = data.project
      const renders = data.renders || []
      const [activeId, setActiveId] = useState('')
      const active = renders.find(r => r.id === activeId) || renders.find(r => r.status === 'done') || renders[0] || null
      const startRender = async () => {
        try { await rpc('startRender', { projectId: p.id }); await refresh(); notify('开始合成成片', 'info') } catch (e) { notify(e.message, 'error') }
      }
      const removeRender = async (renderId) => {
        try { await rpc('deleteRender', { projectId: p.id, renderId }); await refresh() } catch (e) { notify(e.message, 'error') }
      }
      const stage = !active
        ? h(EmptyState, { icon: 'film', title: '还没有成片', description: '点击「合成成片」，系统会用 ffmpeg 把时间线、字幕、动效与配音配乐合成为 MP4。', action: h(Button, { variant: 'primary', icon: 'film', onClick: startRender }, t('nav.render', '合成成片')) })
        : active.status === 'done'
          ? h('video', { key: active.id, src: active.url, controls: true, className: 'dc-final-video' })
          : h('div', { className: 'dc-final-waiting' },
            h(Spinner, { size: 22 }),
            h('span', { className: 'dc-small' }, active.status === 'error' ? `合成失败：${active.error || ''}` : '正在合成成片…'),
            h(Button, { size: 'sm', icon: 'refresh', onClick: refresh }, '刷新状态'))
      return h('div', { className: 'dc-final' },
        h('div', { className: 'dc-final-main dc-scroll' },
          stage,
          active && active.status === 'done' ? h('div', { className: 'dc-row dc-wrap', style: { marginTop: 10 } },
            h('span', { className: 'dc-small dc-muted' }, `${active.durationSec ? active.durationSec.toFixed(1) + 's · ' : ''}${active.width}×${active.height} · ${fmtDate(active.createdAt)}`),
            h('span', { className: 'dc-spacer' }),
            h('a', { className: 'dc-btn dc-btn-primary', href: `${active.url}?download=1`, download: true }, t('agent.downloadMp4', '下载 MP4')),
            active.srtUrl ? h('a', { className: 'dc-btn', href: `${active.srtUrl}?download=1`, download: true }, t('agent.downloadSrt', '下载 SRT')) : null) : null),
        h('aside', { className: 'dc-final-list dc-scroll' },
          h('div', { className: 'dc-row', style: { justifyContent: 'space-between', marginBottom: 8 } },
            h('span', { className: 'dc-bold dc-small' }, `${t('agent.renders', '成片与导出')}（${renders.length}）`),
            h(Button, { size: 'sm', variant: 'primary', icon: 'film', onClick: startRender }, t('nav.render', '合成成片'))),
          renders.length
            ? renders.map(r => h('div', {
              key: r.id, className: cls('dc-final-item', active && active.id === r.id && 'active'), onClick: () => setActiveId(r.id),
            },
              h('div', { className: 'dc-col', style: { gap: 1, flex: 1, minWidth: 0 } },
                h('span', { className: 'dc-small dc-bold dc-ellipsis' }, r.title),
                h('span', { className: 'dc-tiny dc-muted' }, `${fmtDate(r.createdAt)}${r.durationSec ? ` · ${r.durationSec.toFixed(1)}s` : ''}`)),
              h(Pill, { tone: r.status === 'done' ? 'green' : r.status === 'error' ? 'red' : 'amber' }, r.status === 'done' ? '完成' : r.status === 'error' ? '失败' : r.status === 'cancelled' ? '已取消' : '进行中'),
              h(IconButton, { icon: 'trash', title: '删除成片记录', size: 'sm', onClick: (e) => { e.stopPropagation(); removeRender(r.id) } })))
            : h('div', { className: 'dc-tiny dc-muted' }, '暂无成片。')))
    }

// ---- 90-app.js ----
    // ---- workspace shell ------------------------------------------------------
    function WorkspaceView({ projectId, autoIntent, onBack, ctx, t, health, onOpenModelConfig, onOpenShortcuts, initialData, initialView }) {
      const { data, error, loading, refresh } = useProjectData(projectId, initialData)
      const [view, setView] = useState(initialView || 'blueprint')
      const [selection, setSelection] = useState(null)
      const [contextRefs, setContextRefs] = useState([])
      const [selectedText, setSelectedText] = useState('')
      const [live, setLive] = useState(null)
      const [history, setHistory] = useState({ undo: [], redo: [] })
      const [railOpen, setRailOpen] = useState(true)
      const [lightbox, setLightbox] = useState(null)
      const [busy, setBusy] = useState(false)
      const [confirmDelete, setConfirmDelete] = useState(false)
      const playback = useMemo(() => createPlayback(), [projectId])
      const narrow = useMediaQuery('(max-width: 1180px)')
      const lastTimelineRef = useRef('')
      const autoRef = useRef(false)

      const addRef = useCallback((ref) => {
        if (!ref) return
        setContextRefs(prev => {
          const key = `${ref.type}_${ref.id || ref.label}`
          if (prev.some(r => `${r.type}_${r.id || r.label}` === key)) return prev
          return [...prev.slice(-24), ref]
        })
      }, [])
      const removeRef = useCallback((index) => setContextRefs(prev => prev.filter((_, i) => i !== index)), [])

      // Live Agent run state while a chat job is running.
      useEffect(() => {
        if (!data) return undefined
        const running = (data.jobs || []).some(j => j.type === 'agent_chat' && (j.status === 'running' || j.status === 'queued'))
        if (!running) {
          setLive(prev => (prev && prev.running ? { ...prev, running: false } : prev))
          return undefined
        }
        let cancelled = false
        const poll = async () => {
          try { const state = await rpc('chatState', { projectId }); if (!cancelled) setLive(state) } catch { /* transient */ }
        }
        poll()
        const id = setInterval(poll, 700)
        return () => { cancelled = true; clearInterval(id) }
      }, [data, projectId])

      // Undo / redo for manual timeline edits.
      const commitOps = useCallback(async (ops) => {
        if (!data || !ops || !ops.length) return
        const before = cloneJson(data.project.timeline)
        try {
          await rpc('applyTimelineOps', { projectId, ops })
          setHistory(h => ({ undo: [...h.undo.slice(-49), before], redo: [] }))
          await refresh()
        } catch (e) { notify(e.message, 'error') }
      }, [data, projectId, refresh])

      const undo = useCallback(async () => {
        if (!data || !history.undo.length) return
        const previous = history.undo[history.undo.length - 1]
        const current = cloneJson(data.project.timeline)
        try {
          await rpc('applyTimelineOps', { projectId, ops: [{ type: 'restoreTimeline', timeline: previous }] })
          setHistory(h => ({ undo: h.undo.slice(0, -1), redo: [...h.redo, current] }))
          await refresh()
        } catch (e) { notify(e.message, 'error') }
      }, [data, history, projectId, refresh])

      const redo = useCallback(async () => {
        if (!data || !history.redo.length) return
        const next = history.redo[history.redo.length - 1]
        const current = cloneJson(data.project.timeline)
        try {
          await rpc('applyTimelineOps', { projectId, ops: [{ type: 'restoreTimeline', timeline: next }] })
          setHistory(h => ({ undo: [...h.undo, current], redo: h.redo.slice(0, -1) }))
          await refresh()
        } catch (e) { notify(e.message, 'error') }
      }, [data, history, projectId, refresh])

      const undoRef = useRef(undo)
      undoRef.current = undo
      const redoRef = useRef(redo)
      redoRef.current = redo

      useEffect(() => {
        const onKey = (e) => {
          const el = e.target
          const tag = el && el.tagName ? el.tagName.toLowerCase() : ''
          if (tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable)) return
          if (!(e.ctrlKey || e.metaKey)) return
          if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); if (e.shiftKey) redoRef.current(); else undoRef.current() }
          else if (e.key === 'y' || e.key === 'Y') { e.preventDefault(); redoRef.current() }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [])

      // External timeline changes (agent edits) invalidate the redo stack.
      useEffect(() => {
        if (!data) return
        const json = JSON.stringify(data.project.timeline)
        if (lastTimelineRef.current && lastTimelineRef.current !== json) {
          setHistory(h => (h.redo.length ? { ...h, redo: [] } : h))
        }
        lastTimelineRef.current = json
      }, [data])

      // Auto-start the creation flow launched from the home composer.
      useEffect(() => {
        if (!data || autoRef.current || !autoIntent) return
        autoRef.current = true
        const run = async () => {
          try {
            if (autoIntent.kind === 'edit' && autoIntent.hasMaterial) {
              setView('workbench')
              const analyzed = await rpc('startStep', { projectId, step: 'analyze' })
              if (analyzed && analyzed.job) await rpc('waitForJob', { jobId: analyzed.job.id, timeoutMs: 900000 })
              await rpc('startStep', { projectId, step: 'roughcut', args: { goal: autoIntent.goal || '', targetDurationSec: 60 } })
            } else if (autoIntent.goal) {
              setView('blueprint')
              await rpc('startStep', { projectId, step: 'script', args: { prompt: autoIntent.goal, episodeCount: 3 } })
            }
            await refresh()
          } catch (e) { notify(`自动启动提示：${e.message}`, 'error') }
        }
        run()
      }, [data, autoIntent, projectId, refresh])

      if (!data) {
        if (error) {
          return h('div', { className: 'dc-workspace' },
            h(EmptyState, { icon: 'alert', title: '项目加载失败', description: error, action: h(Button, { icon: 'refresh', onClick: refresh }, '重试') }))
        }
        return h('div', { className: 'dc-workspace', style: { padding: 24 } }, h(Skeleton, { lines: 8, height: 18 }))
      }

      const p = data.project
      const addSegment = (asset, seg) => {
        const op = asset.kind === 'image'
          ? { type: 'addClip', assetId: asset.id, duration: 4 }
          : {
            type: 'addClip', assetId: asset.id,
            sourceStart: seg ? Number(seg.start) || 0 : 0,
            duration: seg ? Math.max(1, Number(seg.end) - Number(seg.start)) : Math.min(asset.durationSec || 8, 10),
          }
        commitOps([op])
        notify('已加入时间线', 'success')
      }
      const onContinue = async () => {
        setBusy(true)
        try {
          const r = await rpc('continueProduction', { projectId })
          await refresh()
          if (r && r.confirmationRequired) notify('付费生产确认卡已展示在右侧，请点击「继续」', 'info')
          else if (r && (r.paused || r.code === 'SCRIPT_CONFIRMATION_REQUIRED')) notify(r.reason || '请先确认剧本', 'error')
          else if (r && r.started) notify('已推进下一步制作任务', 'info')
        } catch (e) { notify(e.message, 'error') } finally { setBusy(false) }
      }
      const onRender = async () => {
        try {
          await rpc('startRender', { projectId })
          await refresh()
          setView('final')
          notify('开始合成成片', 'info')
        } catch (e) { notify(e.message, 'error') }
      }
      const jump = (locator) => {
        if (!locator) return
        if (locator.tab === 'timeline') setView('workbench')
        else if (locator.tab === 'assets') setView('assets')
        else setView('blueprint')
      }
      const renameProject = async (title) => {
        try { await rpc('updateProject', { projectId, patch: { title } }); await refresh() } catch (e) { notify(e.message, 'error') }
      }

      const viewTabs = [
        { value: 'blueprint', label: t('nav.blueprint', '蓝图'), icon: 'book' },
        { value: 'workbench', label: t('nav.workbench', '工作台'), icon: 'layers' },
        { value: 'assets', label: `${t('nav.assets', '资产库')} ${data.assets.length}`, icon: 'grid' },
        { value: 'final', label: `${t('nav.final', '成片')} ${(data.renders || []).length}`, icon: 'film' },
      ]

      const topBar = h('div', { className: 'dc-topbar' },
        h(IconButton, { icon: 'arrowLeft', title: t('nav.projects', '项目'), onClick: onBack }),
        h('div', { className: 'dc-col', style: { gap: 0, minWidth: 110, maxWidth: 260 } },
          h(CommitInput, { value: p.title, className: 'dc-input dc-input-ghost dc-bold', onCommit: renameProject }),
          h('span', { className: 'dc-tiny dc-muted' }, `${kindLabel(t, p.kind)} · ${p.ratio} · ${p.resolution}`)),
        h('span', { className: 'dc-divider' }),
        h(Tabs, { tabs: viewTabs, value: view, onChange: setView }),
        h('span', { className: 'dc-spacer' }),
        h(ModelBadges, { health, onClick: onOpenModelConfig }),
        h(Button, { size: 'sm', icon: 'play', loading: busy, onClick: onContinue }, t('nav.continue', '继续制作')),
        h(Button, { size: 'sm', variant: 'primary', icon: 'film', onClick: onRender }, t('nav.render', '合成成片')),
        h(Menu, {
          title: t('nav.more', '更多'),
          items: [
            { label: t('agent.export', '导出工程包'), icon: 'download', onClick: async () => { try { const r = await rpc('exportProject', { projectId }); window.open(r.url, '_blank') } catch (e) { notify(e.message, 'error') } } },
            { label: t('agent.saveTemplate', '另存为模板'), icon: 'save', onClick: async () => { try { await rpc('saveAsTemplate', { projectId }); notify('已保存为自定义模板', 'success') } catch (e) { notify(e.message, 'error') } } },
            { label: t('home.duplicate', '复制项目'), icon: 'copy', onClick: async () => { try { const r = await rpc('duplicateProject', { projectId }); notify('已复制项目', 'success'); onBack(); void r } catch (e) { notify(e.message, 'error') } } },
            { label: t('shortcuts.title', '键盘快捷键'), icon: 'help', onClick: onOpenShortcuts },
            { divider: true },
            {
              label: confirmDelete ? t('home.confirmDelete', '确认删除？') : t('home.delete', '删除项目'), icon: 'trash', danger: true,
              onClick: async () => {
                if (!confirmDelete) { setConfirmDelete(true); setTimeout(() => setConfirmDelete(false), 4000); return }
                try { await rpc('deleteProject', { projectId }); notify('项目已删除'); onBack() } catch (e) { notify(e.message, 'error') }
              },
            },
          ],
        }),
        narrow ? h(IconButton, { icon: 'sidebar', title: 'Agent / 审阅 / 任务', active: railOpen, onClick: () => setRailOpen(!railOpen) }) : null)

      let main
      if (view === 'blueprint') {
        main = h(BlueprintView, {
          data, t, health, refresh,
          onOpenAsset: setLightbox, onSelectionText: setSelectedText, onNavigate: setView, onContinue, onAddSegment: addSegment, onAddRef: addRef,
        })
      } else if (view === 'workbench') {
        main = h(WorkbenchView, {
          data, t, playback, selection, onSelect: setSelection, onCommit: commitOps, onAddRef: addRef,
          canUndo: history.undo.length > 0, canRedo: history.redo.length > 0, onUndo: undo, onRedo: redo, onOpenAsset: setLightbox,
        })
      } else if (view === 'assets') {
        main = h(AssetsView, { data, t, refresh, onAddRef: addRef, onCommit: commitOps })
      } else {
        main = h(FinalCutView, { data, t, refresh })
      }

      const selectionPill = selectedText ? h('div', { className: 'dc-selection-pill' },
        h(Icon, { name: 'type', size: 13 }),
        h('span', { className: 'dc-small dc-ellipsis', style: { maxWidth: 320 } }, `已选中「${selectedText}」`),
        h(Button, {
          size: 'sm', variant: 'primary', icon: 'message',
          onClick: () => { addRef({ type: 'text', label: `文本：${selectedText.slice(0, 24)}`, text: selectedText }); setSelectedText('') },
        }, t('agent.addSelection', '加入对话')),
        h(IconButton, { icon: 'x', title: '关闭', size: 'sm', onClick: () => setSelectedText('') })) : null

      return h('div', { className: 'dc-workspace' },
        topBar,
        h('div', { className: 'dc-ws-body' },
          h('div', { className: 'dc-ws-main' }, main),
          (!narrow || railOpen)
            ? h('div', { className: cls('dc-ws-rail', narrow && 'dc-ws-rail-drawer') },
              h(RightRail, { data, t, health, refresh, contextRefs, onAddRef: addRef, onRemoveRef: removeRef, live, onJump: jump }))
            : null),
        selectionPill,
        lightbox ? h(Lightbox, { asset: lightbox, onClose: () => setLightbox(null) }) : null)
    }

    // ---- root -----------------------------------------------------------------
    function CreatorApp({ ctx, t }) {
      const [view, setView] = useState({ name: 'home' })
      const [health, setHealth] = useState(null)
      const [modelModal, setModelModal] = useState(false)
      const [shortcuts, setShortcuts] = useState(false)
      const [, setLocaleTick] = useState(0)

      const loadHealth = useCallback(async () => {
        try { setHealth(await rpc('health')) } catch (e) { notify(`Creator Host 服务不可用：${e.message}`, 'error') }
      }, [])
      useEffect(() => { loadHealth() }, [loadHealth])
      useEffect(() => {
        const locale = ctx.locale
        if (!locale || typeof locale.subscribe !== 'function') return undefined
        return locale.subscribe(() => setLocaleTick(n => n + 1))
      }, [ctx])

      const safeHealth = health || { models: {}, settings: { requireProductionConfirmation: true }, llmProviders: [], degraded: false, missing: [] }
      return h('div', { className: 'dc-app' },
        h('style', null, CSS),
        view.name === 'home'
          ? h(HomeView, {
            t, health: safeHealth,
            onOpenProject: (projectId, intent) => setView({ name: 'workspace', projectId, intent: intent || {} }),
            onOpenModelConfig: () => setModelModal(true),
          })
          : h(WorkspaceView, {
            projectId: view.projectId, autoIntent: view.intent, onBack: () => { setView({ name: 'home' }); loadHealth() },
            ctx, t, health: safeHealth, onOpenModelConfig: () => setModelModal(true), onOpenShortcuts: () => setShortcuts(true),
          }),
        modelModal && health ? h(ModelConfigModal, { health, onSaved: loadHealth, onClose: () => setModelModal(false) }) : null,
        shortcuts ? h(ShortcutsModal, { onClose: () => setShortcuts(false) }) : null,
        h(ToastHost))
    }

    function CreatorSidebarIcon(props) {
      const size = (props && props.size) || 18
      const color = props && props.active ? 'var(--dsw-alias-brand-primary,#247bbf)' : 'currentColor'
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, style: { display: 'block' } },
        h('rect', { x: 3, y: 8, width: 18, height: 13, rx: 2.5, fill: props && props.active ? color : 'none', stroke: color, strokeWidth: 1.7 }),
        h('path', { d: 'M4 7.5H20L21 3.5L5 2.5L4 7.5Z', stroke: color, strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M8.5 4.5L10 7.2M13 4L14.5 6.7M17 3.7L18.5 6.4', stroke: color, strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { d: 'M10 12L15.5 14.8L10 17.5V12Z', fill: props && props.active ? '#fff' : color }))
    }

    function apply(ctx) {
      const t = makeTranslator(ctx)
      try {
        if (ctx.locale && typeof ctx.locale.register === 'function') {
          ctx.locale.register(NS, 'en', STRINGS.en)
          ctx.locale.register(NS, 'zh', STRINGS.zh)
        }
      } catch { /* locale registration is optional */ }

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id: 'creator', order: 20, label: () => t('home.title', 'Creator 视频创作'),
      }, CreatorSidebarIcon))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: 'creator',
      }, () => h(CreatorApp, { ctx, t })))
    }

// ---- 99-tail.js ----
    const plugin = { name: NS, inject: ['slots', 'locale', 'layout'], apply }
    // Smoke-test hook: expose internal components only when a test harness asks for them.
    if (globalThis.__DSH_CREATOR_TEST__) {
      plugin.__test = {
        CreatorApp, HomeView, WorkspaceView, BlueprintView, StoryboardGrid, WorkbenchView, PreviewMonitor, Timeline,
        ElementInspector, AssetsView, AgentDock, DecisionTray, TaskQueue, RightRail, ModelConfigModal, ShortcutsModal,
        FinalCutView, makeTranslator, STRINGS,
      }
    }
    return plugin
  },
})

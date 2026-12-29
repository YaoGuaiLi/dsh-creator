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

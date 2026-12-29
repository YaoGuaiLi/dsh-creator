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

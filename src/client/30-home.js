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

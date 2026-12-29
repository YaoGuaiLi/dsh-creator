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

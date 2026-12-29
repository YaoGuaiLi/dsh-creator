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

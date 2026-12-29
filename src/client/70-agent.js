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

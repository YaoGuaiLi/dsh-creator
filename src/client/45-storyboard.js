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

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

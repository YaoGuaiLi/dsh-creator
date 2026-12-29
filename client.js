/* dsh-creator browser client — native React workbench registered in DSH's module loader. */
window.__ModuleLoader__.load({
  id: 'dsh-creator',
  factory(require) {
    const React = require('react')
    const { createElement: h, useState, useEffect, useMemo, useRef, useCallback } = React

    const NS = 'dsh-creator'
    const ROOT_ROUTE = '/dsh-creator'

    const STRINGS = {
      zh: {
        panelTitle: 'Creator 视频创作',
        heroSubtitle: '提出目标、提供素材、把握方向 —— Agent 负责策划、生成、剪辑与合成',
        kind_short_drama: '短剧创作',
        kind_edit: '素材剪辑',
        kind_general: '通用创作',
        ratio: '画幅',
        resolution: '分辨率',
        style: '视觉风格',
        goalPlaceholder: '例如：做一个快节奏、强冲突、结局温暖的短剧；或把这些视频素材剪成 1 分钟精彩合集',
        scriptFirst: '先写剧本，确认后再生成图片／视频',
        launchAgent: '启动 Agent',
        myProjects: '我的项目',
        templates: '创作模板',
        modelConfig: '模型配置',
        openStudio: '打开工作台',
        previewFinal: '成片预览',
        confirmScript: '确认剧本并允许制作',
        returnScript: '返回剧本阶段',
        scriptConfirmedBadge: '剧本已确认',
        scriptPendingBadge: '剧本待确认',
        mediaOpenBadge: '全流程制作',
        continueMake: '继续制作',
        renderFinal: '合成成片',
        assets: '资产库',
        storyboard: '分镜',
        scriptBlueprint: '剧本与蓝图',
        roughCut: '素材理解与剪辑',
        agent: 'Agent 协作',
        decisionTray: '决策托盘',
        tasks: '任务与导出',
        keep: '保留',
        undo: '撤销',
        keepAll: '全部保留',
        undoAll: '全部撤销',
        approveContinue: '继续',
        cancel: '取消',
        send: '发送',
        stop: '停止',
      },
      en: {
        panelTitle: 'Creator Studio',
        heroSubtitle: 'You bring goals, footage and direction — the Agent plans, generates, edits and renders',
        kind_short_drama: 'Short drama',
        kind_edit: 'Footage edit',
        kind_general: 'General',
        ratio: 'Aspect ratio',
        resolution: 'Resolution',
        style: 'Visual style',
        goalPlaceholder: 'e.g. a fast-paced short drama with a warm ending; or cut these clips into a 1-minute highlight reel',
        scriptFirst: 'Write script first; confirm before image/video generation',
        launchAgent: 'Launch Agent',
        myProjects: 'My projects',
        templates: 'Templates',
        modelConfig: 'Model settings',
        openStudio: 'Open studio',
        previewFinal: 'Preview final cut',
        confirmScript: 'Confirm script & allow production',
        returnScript: 'Back to script stage',
        scriptConfirmedBadge: 'Script confirmed',
        scriptPendingBadge: 'Script pending',
        mediaOpenBadge: 'Full pipeline open',
        continueMake: 'Continue production',
        renderFinal: 'Render final cut',
        assets: 'Assets',
        storyboard: 'Storyboard',
        scriptBlueprint: 'Script & blueprint',
        roughCut: 'Source intelligence',
        agent: 'Agent dock',
        decisionTray: 'Review tray',
        tasks: 'Tasks & export',
        keep: 'Keep',
        undo: 'Undo',
        keepAll: 'Keep all',
        undoAll: 'Undo all',
        approveContinue: 'Continue',
        cancel: 'Cancel',
        send: 'Send',
        stop: 'Stop',
      },
    }

    function makeTranslator(ctx) {
      const bound = ctx.locale?.bind ? ctx.locale.bind(NS) : null
      const currentId = () => {
        try {
          const snap = ctx.locale?.getLocale?.() || ctx.locale?.getSnapshot?.()
          return String(snap?.locale || snap?.id || 'zh')
        } catch { return 'zh' }
      }
      return (key) => {
        const lang = currentId().toLowerCase().startsWith('zh') ? 'zh' : 'en'
        if (bound) {
          try {
            const v = bound(key)
            if (v && v !== key) return v
          } catch { /* fallback */ }
        }
        return STRINGS[lang][key] || STRINGS.zh[key] || key
      }
    }

    // ---- HTTP helpers --------------------------------------------------------
    async function rpc(method, args = {}) {
      const res = await fetch(`${ROOT_ROUTE}/rpc`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ method, args }),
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
      const res = await fetch(`${ROOT_ROUTE}/upload?projectId=${encodeURIComponent(projectId)}&filename=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': file.type || 'application/octet-stream' },
        body: file,
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || body.ok === false) throw new Error(body.error || `上传失败 HTTP ${res.status}`)
      return body.result.asset
    }

    function fmtTime(sec) {
      const s = Math.max(0, Number(sec) || 0)
      const m = Math.floor(s / 60)
      const r = Math.floor(s % 60)
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    }

    function fmtDate(iso) {
      if (!iso) return ''
      const d = new Date(iso)
      return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }

    // ---- CSS -----------------------------------------------------------------
    const CSS = `
.dc-root{position:relative;display:flex;flex-direction:column;height:100%;width:100%;min-height:0;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:13px;line-height:1.5;overflow:hidden;font-family:var(--dsh-font-family-sans,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif)}
.dc-root *{box-sizing:border-box}
.dc-scroll{overflow:auto;scrollbar-width:thin}
.dc-row{display:flex;align-items:center;gap:8px;min-width:0}
.dc-col{display:flex;flex-direction:column;gap:8px;min-width:0}
.dc-wrap{flex-wrap:wrap}
.dc-grow{flex:1;min-width:0}
.dc-muted{color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-small{font-size:12px}
.dc-tiny{font-size:11px}
.dc-bold{font-weight:600}
.dc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:5px 11px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.24));background:var(--dsw-alias-bg-layer-1,#f7f8fa);color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer;font-size:12px;line-height:1.4;white-space:nowrap;transition:background .15s,border-color .15s}
.dc-btn:hover{background:var(--dsw-alias-bg-layer-2,#eef0f4)}
.dc-btn:disabled{opacity:.5;cursor:not-allowed}
.dc-btn-primary{background:var(--dsw-alias-brand-primary,#247bbf);border-color:var(--dsw-alias-brand-primary,#247bbf);color:#fff}
.dc-btn-primary:hover{filter:brightness(1.08);background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-btn-warn{background:var(--dsw-alias-state-warn-primary,#d97706);border-color:transparent;color:#fff}
.dc-btn-ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-btn-ghost:hover{background:var(--dsw-alias-bg-layer-2,#eef0f4);color:var(--dsw-alias-label-primary,#1f2328)}
.dc-btn-danger{color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-btn-sm{padding:2px 8px;font-size:11px;border-radius:5px}
.dc-input,.dc-select,.dc-textarea{width:100%;padding:6px 9px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.24));background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:12px;font-family:inherit;outline:none}
.dc-input:focus,.dc-select:focus,.dc-textarea:focus{border-color:var(--dsw-alias-brand-primary,#247bbf)}
.dc-textarea{resize:vertical;min-height:54px;line-height:1.5}
.dc-card{background:var(--dsw-alias-bg-layer-1,#f7f8fa);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));border-radius:10px;padding:12px}
.dc-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;background:var(--dsw-alias-bg-layer-2,#eef0f4);color:var(--dsw-alias-label-secondary,#6e7781);white-space:nowrap}
.dc-pill-green{background:rgba(16,185,129,.14);color:var(--dsw-alias-state-success-primary,#10b981)}
.dc-pill-amber{background:rgba(245,158,11,.16);color:var(--dsw-alias-state-warn-primary,#d97706)}
.dc-pill-red{background:rgba(239,68,68,.14);color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-pill-blue{background:rgba(59,130,246,.14);color:var(--dsw-alias-brand-primary,#3b82f6)}
.dc-tabs{display:flex;gap:4px;padding:3px;background:var(--dsw-alias-bg-layer-1,#f1f3f5);border-radius:8px}
.dc-tab{padding:4px 10px;border-radius:6px;cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary,#6e7781);border:none;background:transparent;white-space:nowrap}
.dc-tab-active{background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.dc-mask{position:absolute;inset:0;z-index:50;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:24px}
.dc-modal{width:min(860px,96%);max-height:92%;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.24);overflow:hidden}
.dc-modal-head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-modal-body{padding:16px 18px;overflow:auto}
.dc-thumb{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#0f172a;display:block}
.dc-thumb-contain{width:100%;aspect-ratio:16/9;object-fit:contain;border-radius:6px;background:#0b1220;display:block}
.dc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.dc-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.dc-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.dc-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.dc-bar{height:5px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,rgba(128,128,128,.2));overflow:hidden}
.dc-bar>div{height:100%;background:var(--dsw-alias-brand-primary,#247bbf);transition:width .25s}
.dc-tl-wrap{border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:8px;background:var(--dsw-alias-bg-layer-1,#f8fafc);overflow:auto;position:relative}
.dc-tl-inner{position:relative;min-width:100%}
.dc-clip{border-radius:5px;padding:3px 6px;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;border:1.5px solid transparent;color:#fff;user-select:none}
.dc-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:999px;background:rgba(36,123,191,.12);color:var(--dsw-alias-brand-primary,#247bbf);font-size:11px;max-width:100%}
.dc-chip button{border:none;background:none;color:inherit;cursor:pointer;padding:0;line-height:1;font-size:13px}
.dc-bubble{max-width:92%;padding:8px 10px;border-radius:10px;background:var(--dsw-alias-bg-layer-1,#f4f6f8);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.15));white-space:pre-wrap;word-break:break-word}
.dc-bubble-user{background:rgba(36,123,191,.12);border-color:rgba(36,123,191,.25);align-self:flex-end}
.dc-diff-pre{max-height:170px;overflow:auto;padding:7px 9px;border-radius:6px;font-size:11px;white-space:pre-wrap;word-break:break-word;background:var(--dsw-alias-bg-layer-2,#f1f5f9);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.15))}
.dc-switch{width:32px;height:18px;border-radius:999px;background:var(--dsw-alias-border-l2,#cbd5e1);border:none;position:relative;cursor:pointer;padding:0}
.dc-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-switch::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .15s}
.dc-switch[aria-checked="true"]::after{left:16px}
.dc-seg{display:flex;gap:0;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.25));border-radius:7px;overflow:hidden}
.dc-seg button{padding:5px 12px;border:none;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-secondary,#6e7781);cursor:pointer;font-size:12px}
.dc-seg button.active{background:var(--dsw-alias-brand-primary,#247bbf);color:#fff;font-weight:600}
.dc-mention-menu{position:absolute;bottom:100%;left:8px;right:8px;margin-bottom:6px;max-height:220px;overflow:auto;background:var(--dsw-alias-bg-overlay,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.16);z-index:30}
.dc-mention-item{padding:6px 10px;cursor:pointer;font-size:12px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.1))}
.dc-mention-item:hover{background:var(--dsw-alias-bg-layer-2,#eef0f4)}
.dc-banner{padding:8px 14px;background:rgba(245,158,11,.12);border-bottom:1px solid rgba(245,158,11,.25);font-size:12px;display:flex;align-items:center;gap:10px}
.dc-section-title{font-weight:600;font-size:13px;margin:2px 0}
.dc-kbd{font-family:monospace;font-size:11px;background:var(--dsw-alias-bg-layer-2,#eee);padding:1px 5px;border-radius:4px}
`

    // ---- Basic UI primitives -------------------------------------------------
    function Modal({ title, onClose, children, footer, width }) {
      useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      return h('div', { className: 'dc-mask', onMouseDown: (e) => { if (e.target === e.currentTarget) onClose?.() } },
        h('div', { className: 'dc-modal', style: width ? { width: `min(${width}px,96%)` } : undefined },
          h('div', { className: 'dc-modal-head' },
            h('div', { className: 'dc-bold', style: { fontSize: 14 } }, title),
            h('button', { className: 'dc-btn dc-btn-ghost dc-btn-sm', onClick: onClose, 'aria-label': 'Close' }, '✕')),
          h('div', { className: 'dc-modal-body dc-col' }, children),
          footer ? h('div', { className: 'dc-row', style: { justifyContent: 'flex-end', padding: '12px 18px', borderTop: '1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))' } }, footer) : null))
    }

    function Toast({ toast, onClear }) {
      useEffect(() => {
        if (!toast) return undefined
        const t = setTimeout(onClear, 5000)
        return () => clearTimeout(t)
      }, [toast, onClear])
      if (!toast) return null
      return h('div', { style: { position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 80, maxWidth: '80%', padding: '9px 14px', borderRadius: 8, background: toast.error ? 'rgba(185,28,28,.96)' : 'rgba(30,41,59,.95)', color: '#fff', fontSize: 12, boxShadow: '0 8px 24px rgba(0,0,0,.25)' } }, toast.text)
    }

    function MediaThumb({ asset, shot, height = 150 }) {
      const style = { height, width: '100%', objectFit: 'cover', borderRadius: 6, background: '#0b1220' }
      const src = shot?.videoUrl || asset?.url
      if (asset?.kind === 'video' || (shot && shot.videoUrl)) {
        return h('video', { src, poster: shot?.poster || undefined, muted: true, loop: true, playsInline: true, style, onMouseEnter: (e) => e.currentTarget.play().catch(() => {}), onMouseLeave: (e) => e.currentTarget.pause() })
      }
      if ((asset && asset.kind === 'image') || (shot && shot.poster)) {
        return h('img', { src: asset?.kind === 'image' ? asset.url : shot.poster, alt: asset?.name || shot?.title || '', style, loading: 'lazy' })
      }
      return h('div', { style: { ...style, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 12, padding: 10, textAlign: 'center' } },
        asset?.kind === 'audio' ? '🎵 音频素材' : (shot?.description || '待生成画面'))
    }

    // ---- Model configuration modal -------------------------------------------
    function ModelConfigModal({ health, onSaved, onClose, notify }) {
      const s0 = health.settings
      const [cfg, setCfg] = useState(() => JSON.parse(JSON.stringify(s0)))
      const [modelsFor, setModelsFor] = useState([])
      const [saving, setSaving] = useState(false)

      useEffect(() => {
        if (cfg.llmProvider) rpc('listLlmModels', { provider: cfg.llmProvider }).then(r => setModelsFor(Array.isArray(r) ? r : (r.models || []))).catch(() => {})
      }, [cfg.llmProvider])

      const setF = (k, v) => setCfg(prev => ({ ...prev, [k]: v }))
      const setProfile = (idx, key, val) => {
        const list = [...(cfg.profiles || [])]
        list[idx] = { ...list[idx], [key]: val }
        setF('profiles', list)
      }
      const addProfile = (kind = 'image') => {
        const defaults = {
          image: { protocol: 'dashscope', model: 'wan2.5-t2i-preview', baseUrl: '' },
          video: { protocol: 'dashscope', model: 'wan3.0-video', baseUrl: '' },
          vlm: { protocol: 'openai-compatible', model: 'qwen-vl-max', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
          asr: { protocol: 'dashscope', model: 'qwen3-asr-flash', baseUrl: '' },
          tts: { protocol: 'dashscope', model: 'qwen-tts', baseUrl: '' },
          llm: { protocol: 'dsh-llm', model: '', baseUrl: '' },
        }[kind]
        setF('profiles', [...(cfg.profiles || []), { id: 'p_' + Math.random().toString(36).slice(2, 8), kind, name: `${kind}-${(cfg.profiles || []).length + 1}`, apiKeyEnv: '', ...defaults }])
      }

      const save = async () => {
        setSaving(true)
        try {
          await rpc('saveSettings', { patch: cfg })
          notify('模型配置已保存')
          onSaved()
          onClose()
        } catch (e) { notify(e.message, true) } finally { setSaving(false) }
      }

      return h(Modal, {
        title: '模型配置与生产能力', onClose, width: 920,
        footer: [
          h('button', { key: 'c', className: 'dc-btn', onClick: onClose }, '取消'),
          h('button', { key: 's', className: 'dc-btn dc-btn-primary', disabled: saving, onClick: save }, saving ? '保存中…' : '保存配置'),
        ],
      },
        h('div', { className: 'dc-row dc-wrap', style: { padding: '8px 10px', borderRadius: 8, background: 'var(--dsw-alias-bg-layer-1,#f6f8fa)' } },
          ['llm', 'image', 'video', 'vlm', 'asr', 'tts'].map(k => {
            const m = health.models?.[k]
            return h('span', { key: k, className: `dc-pill ${m?.configured ? 'dc-pill-green' : ''}` }, `${k.toUpperCase()}: ${m?.configured ? m.detail : '未配置（可选）'}`)
          })),
        h('div', { className: 'dc-card' },
          h('div', { className: 'dc-section-title' }, '剧本与付费保护'),
          h('div', { className: 'dc-row', style: { justifyContent: 'space-between', margin: '6px 0' } },
            h('div', null, h('div', { className: 'dc-bold' }, '生产确认卡（付费图片/视频前确认费用）'), h('div', { className: 'dc-small dc-muted' }, '开启后，付费生成须点击「继续」才提交计费任务；关闭则直接执行')),
            h('button', { className: 'dc-switch', role: 'switch', 'aria-checked': cfg.requireProductionConfirmation !== false, onClick: () => setF('requireProductionConfirmation', cfg.requireProductionConfirmation === false) })),
          h('div', { className: 'dc-form-grid' },
            h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, 'ffmpeg 可执行文件路径（留空用系统 PATH）'), h('input', { className: 'dc-input', value: cfg.ffmpegPath || '', onChange: e => setF('ffmpegPath', e.target.value), placeholder: 'ffmpeg' })),
            h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '模型上下文窗口 Token 预算（超限自动降级内联媒体）'), h('input', { className: 'dc-input', type: 'number', value: cfg.contextWindowTokens || 131072, onChange: e => setF('contextWindowTokens', Number(e.target.value)) })),
            h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '单条消息内联媒体最大预算占比'), h('input', { className: 'dc-input', type: 'number', min: 0.05, max: 1, step: 0.05, value: cfg.mediaClampRatio ?? 0.5, onChange: e => setF('mediaClampRatio', Number(e.target.value)) })),
            h('div', { className: 'dc-row', style: { alignSelf: 'end' } },
              h('span', { className: 'dc-small' }, '超限时降级媒体观察块'),
              h('button', { className: 'dc-switch', role: 'switch', 'aria-checked': cfg.mediaObservationDegradeEnabled !== false, onClick: () => setF('mediaObservationDegradeEnabled', cfg.mediaObservationDegradeEnabled === false) })))),
        h('div', { className: 'dc-card' },
          h('div', { className: 'dc-section-title' }, 'LLM 大脑（默认直接复用 DSH 已配置的模型）'),
          h('div', { className: 'dc-form-grid', style: { marginTop: 8 } },
            h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, 'DSH LLM 提供商（留空自动用默认模型）'),
              h('select', { className: 'dc-select', value: cfg.llmProvider || '', onChange: e => setF('llmProvider', e.target.value) },
                h('option', { value: '' }, '（自动：DSH 默认模型）'),
                (health.llmProviders || []).map(p => h('option', { key: p.id, value: p.id }, p.name || p.id)))),
            h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, 'LLM 模型 ID'),
              modelsFor.length
                ? h('select', { className: 'dc-select', value: cfg.llmModel || '', onChange: e => setF('llmModel', e.target.value) },
                    h('option', { value: '' }, '（使用提供商默认）'),
                    modelsFor.map(m => h('option', { key: m.id, value: m.id }, m.name || m.id)))
                : h('input', { className: 'dc-input', value: cfg.llmModel || '', onChange: e => setF('llmModel', e.target.value), placeholder: '如 deepseek-chat' })),
            h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '或自定义 OpenAI 兼容 Base URL（优先于 DSH LLM）'), h('input', { className: 'dc-input', value: cfg.llmBaseUrl || '', onChange: e => setF('llmBaseUrl', e.target.value), placeholder: 'https://api.openai.com/v1' })),
            h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '自定义 Base URL 对应 API Key 环境变量名'), h('input', { className: 'dc-input', value: cfg.llmApiKeyEnv || '', onChange: e => setF('llmApiKeyEnv', e.target.value), placeholder: 'OPENAI_API_KEY / DASHSCOPE_API_KEY' }))),
        ),
        h('div', { className: 'dc-card' },
          h('div', { className: 'dc-row', style: { justifyContent: 'space-between', marginBottom: 8 } },
            h('div', { className: 'dc-section-title' }, `生成与理解模型矩阵（${(cfg.profiles || []).length} 项）`),
            h('div', { className: 'dc-row dc-wrap' },
              ['image', 'video', 'vlm', 'asr', 'tts', 'llm'].map(k => h('button', { key: k, className: 'dc-btn dc-btn-sm', onClick: () => addProfile(k) }, `+ ${k.toUpperCase()}`)))),
          !(cfg.profiles || []).length ? h('div', { className: 'dc-small dc-muted' }, '尚未添加图片/视频等生成模型。点击上方按钮添加；API Key 通过环境变量名引用（如 DASHSCOPE_API_KEY、ARK_API_KEY、OPENAI_API_KEY），不写入配置文件。') : null,
          h('div', { className: 'dc-col' },
            (cfg.profiles || []).map((p, idx) => h('div', { key: p.id || idx, className: 'dc-col', style: { padding: 10, border: '1px solid var(--dsw-alias-border-l1,#e2e8f0)', borderRadius: 8 } },
              h('div', { className: 'dc-row dc-wrap' },
                h('select', { className: 'dc-select', style: { width: 92 }, value: p.kind, onChange: e => setProfile(idx, 'kind', e.target.value) },
                  ['llm', 'vlm', 'image', 'video', 'asr', 'tts'].map(k => h('option', { key: k, value: k }, k.toUpperCase()))),
                h('select', { className: 'dc-select', style: { width: 165 }, value: p.protocol, onChange: e => setProfile(idx, 'protocol', e.target.value) },
                  ['dashscope', 'openai-compatible', 'openai', 'volcengine', 'ark', 'gemini', 'minimax'].map(k => h('option', { key: k, value: k }, k))),
                h('input', { className: 'dc-input dc-grow', style: { minWidth: 140 }, value: p.model || '', onChange: e => setProfile(idx, 'model', e.target.value), placeholder: '精确模型 ID（如 wan3.0-video）' }),
                h('button', { className: 'dc-btn dc-btn-sm dc-btn-danger', onClick: () => setF('profiles', cfg.profiles.filter((_, i) => i !== idx)) }, '删除')),
              h('div', { className: 'dc-row dc-wrap' },
                h('input', { className: 'dc-input dc-grow', style: { minWidth: 200 }, value: p.baseUrl || '', onChange: e => setProfile(idx, 'baseUrl', e.target.value), placeholder: 'Base URL（可选，留空使用官方默认端点）' }),
                h('input', { className: 'dc-input', style: { width: 185 }, value: p.apiKeyEnv || '', onChange: e => setProfile(idx, 'apiKeyEnv', e.target.value), placeholder: 'Key 环境变量（如 DASHSCOPE_API_KEY）' }),
                h('input', { className: 'dc-input', style: { width: 105 }, type: 'number', step: 0.05, value: p.unitPriceCny ?? '', onChange: e => setProfile(idx, 'unitPriceCny', e.target.value === '' ? undefined : Number(e.target.value)), placeholder: '参考单价(¥)' }),
                p.kind === 'tts' ? h('input', { className: 'dc-input', style: { width: 90 }, value: p.voice || '', onChange: e => setProfile(idx, 'voice', e.target.value), placeholder: '音色' }) : null)),
          )),
          h('div', { className: 'dc-section-title', style: { marginTop: 12 } }, '默认使用哪个已添加的配置'),
          h('div', { className: 'dc-form-grid' },
            ['image', 'video', 'vlm', 'asr', 'tts'].map(kind => {
              const key = `${kind}ProfileId`
              const opts = (cfg.profiles || []).filter(p => p.kind === kind || (kind === 'vlm' && p.kind === 'llm'))
              return h('label', { key: kind, className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, `默认 ${kind.toUpperCase()}`),
                h('select', { className: 'dc-select', value: cfg[key] || '', onChange: e => setF(key, e.target.value) },
                  h('option', { value: '' }, opts.length ? `（首个可用 ${kind.toUpperCase()}）` : '未配置'),
                  opts.map(p => h('option', { key: p.id, value: p.id }, `${p.name || p.model} (${p.model})`))))
            }))),
        h('div', { className: 'dc-small dc-muted' }, '能力契约提示：视频生成在提交前会按精确模型校验 t2v/i2v/r2v 模式、时长、分辨率、画幅与参考图数量；R2V 参考图顺序固定为 storyboard → lineup → character → scene → prop。字幕默认透明背景、无衬线字体与轻微阴影，不加气泡底板。')
      )
    }

    // ---- Home page ------------------------------------------------------------
    function HomeView({ t, health, onOpenProject, onOpenModelConfig, notify }) {
      const [projectsData, setProjectsData] = useState({ projects: [] })
      const [templates, setTemplates] = useState([])
      const [goal, setGoal] = useState('')
      const [title, setTitle] = useState('')
      const [kind, setKind] = useState('short_drama')
      const [ratio, setRatio] = useState('16:9')
      const [resolution, setResolution] = useState('720p')
      const [style, setStyle] = useState('')
      const [templateId, setTemplateId] = useState('')
      const [scriptFirst, setScriptFirst] = useState(true)
      const [pendingFiles, setPendingFiles] = useState([])
      const [pathInput, setPathInput] = useState('')
      const [query, setQuery] = useState('')
      const [sort, setSort] = useState('updated')
      const [launching, setLaunching] = useState(false)
      const [previewUrl, setPreviewUrl] = useState(null)
      const [confirmDelete, setConfirmDelete] = useState(null)
      const fileRef = useRef(null)
      const importRef = useRef(null)

      const refreshProjects = useCallback(async () => {
        try {
          const r = await rpc('listProjects', { query, sort })
          setProjectsData(r)
        } catch (e) { notify(e.message, true) }
      }, [query, sort])

      useEffect(() => { refreshProjects() }, [refreshProjects])
      useEffect(() => { rpc('listTemplates').then(r => setTemplates(r.templates || [])).catch(() => {}) }, [])
      useEffect(() => { setScriptFirst(kind === 'short_drama') }, [kind])

      const applyTemplate = (tpl) => {
        setTemplateId(tpl.id === templateId ? '' : tpl.id)
        if (templateId !== tpl.id) {
          setKind(tpl.kind || 'short_drama')
          setRatio(tpl.ratio || '16:9')
          setResolution(tpl.resolution || '720p')
          setStyle(tpl.style || '')
          setGoal(tpl.scriptSeed || '')
        }
      }

      const launch = async () => {
        setLaunching(true)
        try {
          const r = await rpc('createProject', {
            title: title || undefined, goal, kind, ratio, resolution, style, templateId: templateId || undefined,
            requireScriptConfirmation: scriptFirst,
          })
          const pid = r.project.id
          for (const f of pendingFiles) await uploadAssetFile(pid, f)
          for (const p of pathInput.split(/[;\n]/).map(s => s.trim()).filter(Boolean)) {
            await rpc('importAssetFromPath', { projectId: pid, filePath: p }).catch(e => notify(`部分路径导入失败: ${e.message}`, true))
          }
          await refreshProjects()
          onOpenProject(pid, { autoGoal: goal || null, autoKind: kind, hasFiles: pendingFiles.length > 0 || Boolean(pathInput.trim()), templateId })
          setGoal(''); setTitle(''); setPendingFiles([]); setPathInput('')
        } catch (e) { notify(e.message, true) } finally { setLaunching(false) }
      }

      return h('div', { className: 'dc-scroll dc-grow', style: { padding: '28px 32px 60px' } },
        h('div', { style: { maxWidth: 1120, margin: '0 auto' } },
          h('div', { className: 'dc-row', style: { justifyContent: 'space-between', marginBottom: 20 } },
            h('div', null,
              h('div', { className: 'dc-row', style: { gap: 10 } },
                h('span', { style: { fontSize: 24, fontWeight: 700 } }, t('panelTitle')),
                h('span', { className: 'dc-pill dc-pill-blue' }, 'DSH Native')),
              h('div', { className: 'dc-muted', style: { marginTop: 4 } }, t('heroSubtitle'))),
            h('div', { className: 'dc-row' },
              h('button', { className: 'dc-btn', onClick: () => importRef.current?.click() }, '导入项目包'),
              h('input', { ref: importRef, type: 'file', accept: '.json', style: { display: 'none' }, onChange: async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  const text = await file.text()
                  const manifest = JSON.parse(text)
                  const res = await rpc('importProject', { manifest })
                  await refreshProjects()
                  onOpenProject(res.project.id, {})
                  notify('项目导入成功')
                } catch (err) { notify(`导入失败: ${err.message}`, true) }
              } }),
              h('button', { className: 'dc-btn', onClick: onOpenModelConfig }, `⚙ ${t('modelConfig')}`))),

          health.degraded ? h('div', { className: 'dc-banner', style: { borderRadius: 8, marginBottom: 16 } },
            `⚠ 降级运行：缺少 ${(health.missing || []).join('、')}。本地媒体处理与成片合成不可用，请在模型配置中指定 ffmpeg 路径。`) : null,

          // Hero composer card
          h('div', { className: 'dc-card', style: { padding: 18, marginBottom: 22, boxShadow: '0 4px 20px rgba(0,0,0,.03)' } },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between', marginBottom: 12 } },
              h('div', { className: 'dc-seg' },
                ['short_drama', 'edit', 'general'].map(k => h('button', { key: k, className: kind === k ? 'active' : '', onClick: () => setKind(k) }, t('kind_' + k)))),
              h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: onOpenModelConfig }, '模型与能力状态 ▾')),
            h('textarea', { className: 'dc-textarea', style: { minHeight: 86, fontSize: 14 }, placeholder: t('goalPlaceholder'), value: goal, onChange: e => setGoal(e.target.value) }),
            pendingFiles.length || pathInput ? h('div', { className: 'dc-row dc-wrap', style: { marginTop: 8 } },
              pendingFiles.map((f, i) => h('span', { key: i, className: 'dc-chip' }, f.name, h('button', { onClick: () => setPendingFiles(pendingFiles.filter((_, j) => j !== i)) }, '×')))) : null,
            h('div', { className: 'dc-row dc-wrap', style: { marginTop: 10 } },
              h('button', { className: 'dc-btn dc-btn-sm', onClick: () => fileRef.current?.click() }, '+ 添加文件/素材'),
              h('input', { ref: fileRef, type: 'file', multiple: true, style: { display: 'none' }, onChange: e => setPendingFiles([...pendingFiles, ...Array.from(e.target.files || [])]) }),
              h('input', { className: 'dc-input', style: { flex: 1, minWidth: 200 }, value: pathInput, onChange: e => setPathInput(e.target.value), placeholder: '或粘贴本地素材路径/文件夹（多个用分号分隔）' })),
            h('div', { className: 'dc-row dc-wrap', style: { marginTop: 12, gap: 14 } },
              h('div', { className: 'dc-row' }, h('span', { className: 'dc-muted dc-small' }, t('ratio')),
                ['16:9', '9:16', '1:1', '4:3', '3:4'].map(r => h('button', { key: r, className: `dc-btn dc-btn-sm ${ratio === r ? 'dc-btn-primary' : ''}`, onClick: () => setRatio(r) }, r))),
              h('div', { className: 'dc-row' }, h('span', { className: 'dc-muted dc-small' }, t('resolution')),
                ['480p', '720p', '1080p'].map(r => h('button', { key: r, className: `dc-btn dc-btn-sm ${resolution === r ? 'dc-btn-primary' : ''}`, onClick: () => setResolution(r) }, r))),
              h('input', { className: 'dc-input', style: { flex: 1, minWidth: 160 }, value: style, onChange: e => setStyle(e.target.value), placeholder: t('style') + '（可选，如：电影感冷色调）' })),
            h('div', { className: 'dc-row dc-wrap', style: { justifyContent: 'space-between', marginTop: 14 } },
              h('label', { className: 'dc-row dc-small', style: { cursor: 'pointer' } },
                h('input', { type: 'checkbox', checked: scriptFirst, onChange: e => setScriptFirst(e.target.checked) }), t('scriptFirst')),
              h('div', { className: 'dc-row' },
                h('input', { className: 'dc-input', style: { width: 180 }, value: title, onChange: e => setTitle(e.target.value), placeholder: '项目名（可选）' }),
                h('button', { className: 'dc-btn dc-btn-primary', style: { padding: '7px 20px', fontSize: 13 }, disabled: launching, onClick: launch }, launching ? '创建中…' : `🚀 ${t('launchAgent')}`)))),

          // Templates
          h('div', { style: { marginBottom: 24 } },
            h('div', { className: 'dc-section-title', style: { marginBottom: 10 } }, t('templates')),
            h('div', { className: 'dc-grid-3' },
              templates.slice(0, 5).map(tpl => h('div', { key: tpl.id, className: 'dc-card', style: { cursor: 'pointer', borderColor: templateId === tpl.id ? 'var(--dsw-alias-brand-primary,#247bbf)' : undefined }, onClick: () => applyTemplate(tpl) },
                h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
                  h('span', { className: 'dc-bold' }, tpl.name),
                  h('span', { className: 'dc-pill' }, `${tpl.ratio} · ${t('kind_' + tpl.kind)}`)),
                h('div', { className: 'dc-small dc-muted', style: { marginTop: 6, minHeight: 36 } }, tpl.description))))),

          // Projects
          h('div', { className: 'dc-row', style: { justifyContent: 'space-between', marginBottom: 12 } },
            h('div', { className: 'dc-section-title', style: { fontSize: 15 } }, `${t('myProjects')} (${projectsData.projects.length})`),
            h('div', { className: 'dc-row' },
              h('input', { className: 'dc-input', style: { width: 200 }, placeholder: '搜索项目…', value: query, onChange: e => setQuery(e.target.value) }),
              h('select', { className: 'dc-select', style: { width: 120 }, value: sort, onChange: e => setSort(e.target.value) },
                h('option', { value: 'updated' }, '按更新时间'), h('option', { value: 'created' }, '按创建时间'), h('option', { value: 'title' }, '按名称')))),
          !projectsData.projects.length
            ? h('div', { className: 'dc-card', style: { textAlign: 'center', padding: 40, color: 'var(--dsw-alias-label-secondary,#888)' } }, '还没有项目。在上方输入一个想法或导入素材，点击「启动 Agent」开始第一个创作。')
            : h('div', { className: 'dc-grid' },
                projectsData.projects.map(p => h('div', { key: p.id, className: 'dc-card', style: { padding: 10 } },
                  h('div', { style: { position: 'relative', cursor: 'pointer' }, onClick: () => onOpenProject(p.id, {}) },
                    p.thumbnailUrl && !p.thumbnailUrl.endsWith('.mp4')
                      ? h('img', { src: p.thumbnailUrl, className: 'dc-thumb', alt: p.title })
                      : (p.thumbnailUrl ? h('video', { src: p.thumbnailUrl, className: 'dc-thumb', muted: true }) : h('div', { className: 'dc-thumb', style: { display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, background: 'linear-gradient(135deg,#1e293b,#334155)' } }, '🎬')),
                    h('div', { style: { position: 'absolute', top: 6, left: 6, display: 'flex', gap: 4 } },
                      h('span', { className: `dc-pill ${p.scriptConfirmed ? 'dc-pill-green' : 'dc-pill-amber'}` }, p.kind === 'short_drama' && !p.scriptConfirmed ? t('scriptPendingBadge') : t('kind_' + p.kind)))),
                  h('div', { className: 'dc-bold', style: { marginTop: 8, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: p.title }, p.title),
                  h('div', { className: 'dc-small dc-muted', style: { marginTop: 2 } }, `${p.ratio} · ${p.resolution} · 分镜 ${p.shotCount}（成片 ${p.videoReadyCount}）· 资产 ${p.assetCount}`),
                  h('div', { className: 'dc-small dc-muted' }, `更新于 ${fmtDate(p.updatedAt)}${p.pendingReviews ? ` · ${p.pendingReviews} 项待审阅` : ''}`),
                  h('div', { className: 'dc-row dc-wrap', style: { marginTop: 8 } },
                    h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', onClick: () => onOpenProject(p.id, {}) }, t('openStudio')),
                    p.hasRendered ? h('button', { className: 'dc-btn dc-btn-sm', onClick: () => setPreviewUrl({ url: p.latestRenderUrl, title: p.title }) }, t('previewFinal')) : null,
                    h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: async () => { await rpc('duplicateProject', { projectId: p.id }); refreshProjects() } }, '复制'),
                    confirmDelete === p.id
                      ? h('button', { className: 'dc-btn dc-btn-sm dc-btn-danger', onClick: async () => { await rpc('deleteProject', { projectId: p.id }); setConfirmDelete(null); refreshProjects() } }, '确认删除?')
                      : h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost dc-btn-danger', onClick: () => { setConfirmDelete(p.id); setTimeout(() => setConfirmDelete(cur => cur === p.id ? null : cur), 3500) } }, '删除'))))),
        ),
        previewUrl ? h(Modal, { title: `成片预览 — ${previewUrl.title}`, onClose: () => setPreviewUrl(null), width: 900 },
          h('video', { src: previewUrl.url, controls: true, autoPlay: true, style: { width: '100%', maxHeight: '68vh', background: '#000', borderRadius: 8 } }),
          h('div', { className: 'dc-row' }, h('a', { href: `${previewUrl.url}?download=1`, className: 'dc-btn dc-btn-primary', download: true }, '下载成片 MP4'))) : null,
      )
    }

    // ---- Script panel ---------------------------------------------------------
    function ScriptPanel({ data, refresh, notify }) {
      const p = data.project
      const s = p.script
      const [draft, setDraft] = useState({ logline: s.logline, synopsis: s.synopsis, scriptText: s.scriptText, episodes: s.episodes })
      const [genOpen, setGenOpen] = useState(false)
      const [genPrompt, setGenPrompt] = useState('')
      const [epCount, setEpCount] = useState(3)
      const [busy, setBusy] = useState(false)
      const fileRef = useRef(null)
      const dirtyRef = useRef(false)

      useEffect(() => {
        if (!dirtyRef.current) setDraft({ logline: s.logline, synopsis: s.synopsis, scriptText: s.scriptText, episodes: s.episodes })
      }, [p.updatedAt, p.id])

      const savePatch = async (patch) => {
        try { await rpc('updateScript', { projectId: p.id, patch }); dirtyRef.current = false; await refresh() }
        catch (e) { notify(e.message, true) }
      }

      const runGenerate = async () => {
        setBusy(true); setGenOpen(false)
        try {
          const res = await rpc('generateScript', { projectId: p.id, prompt: genPrompt, episodeCount: epCount })
          dirtyRef.current = false
          await refresh()
          notify(res.needsScriptConfirmation ? '剧本已生成！请审阅后点击顶部「确认剧本并允许制作」' : '剧本已生成')
        } catch (e) { notify(e.message, true) } finally { setBusy(false) }
      }

      return h('div', { className: 'dc-col' },
        h('div', { className: 'dc-row dc-wrap' },
          h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', disabled: busy, onClick: () => setGenOpen(true) }, busy ? '生成中…' : '✨ AI 生成/重写剧本'),
          h('button', { className: 'dc-btn dc-btn-sm', onClick: () => fileRef.current?.click() }, '导入剧本文本'),
          h('input', { ref: fileRef, type: 'file', accept: '.txt,.md', style: { display: 'none' }, onChange: async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f) return
            const text = await f.text()
            setDraft(d => ({ ...d, scriptText: text }))
            dirtyRef.current = true
            savePatch({ scriptText: text })
          } }),
          h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: () => savePatch({ logline: draft.logline, synopsis: draft.synopsis, scriptText: draft.scriptText, episodes: draft.episodes }) }, '保存修改')),
        !data.scriptAllowed && p.requireScriptConfirmation ? h('div', { className: 'dc-small', style: { color: 'var(--dsw-alias-state-warn-primary,#d97706)' } }, `当前剧本版本 v${p.scriptVersion} 未确认。修改分集标题、梗概、简介或剧本稿后需重新确认；分镜拆分与镜头说明调整不受影响。`) : null,

        h('div', { className: 'dc-col' },
          h('label', { className: 'dc-small dc-muted' }, '故事梗概 (logline)'),
          h('input', { className: 'dc-input', value: draft.logline || '', onChange: e => { dirtyRef.current = true; setDraft({ ...draft, logline: e.target.value }) }, onBlur: () => { if (dirtyRef.current) savePatch({ logline: draft.logline }) } }),
          h('label', { className: 'dc-small dc-muted' }, '故事简介'),
          h('textarea', { className: 'dc-textarea', value: draft.synopsis || '', onChange: e => { dirtyRef.current = true; setDraft({ ...draft, synopsis: e.target.value }) }, onBlur: () => { if (dirtyRef.current) savePatch({ synopsis: draft.synopsis }) } })),

        h('div', { className: 'dc-section-title' }, `角色与一致性锚点 (${s.characters.length})`),
        s.characters.map(c => h('div', { key: c.id, className: 'dc-card', style: { padding: 8 } },
          h('div', { className: 'dc-row' },
            c.anchorAssetId ? h('img', { src: data.assets.find(a => a.id === c.anchorAssetId)?.url, style: { width: 46, height: 46, borderRadius: 6, objectFit: 'cover' }, alt: c.name }) : null,
            h('div', { className: 'dc-grow' },
              h('div', { className: 'dc-bold' }, `${c.name} `, h('span', { className: 'dc-small dc-muted' }, c.role)),
              h('div', { className: 'dc-small dc-muted' }, c.appearance)),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => {
              const r = await rpc('generateAnchorAssets', { projectId: p.id, target: { characterId: c.id, force: true } })
              notify(r.confirmationRequired ? '已生成锚点生产确认卡，请在右侧点击「继续」' : '已提交锚点生成任务')
            } }, c.anchorAssetId ? '重生成' : '生成锚点图')))),
        !s.characters.length ? h('div', { className: 'dc-small dc-muted' }, 'AI 生成剧本后将自动提炼角色。') : null,

        h('div', { className: 'dc-section-title' }, `分集剧本 (${draft.episodes?.length || 0})`),
        (draft.episodes || []).map((ep, idx) => h('div', { key: ep.id || idx, className: 'dc-card', style: { padding: 8 } },
          h('div', { className: 'dc-row' },
            h('input', { className: 'dc-input dc-grow', value: ep.title, onChange: e => { const list = [...draft.episodes]; list[idx] = { ...ep, title: e.target.value }; dirtyRef.current = true; setDraft({ ...draft, episodes: list }) }, onBlur: () => { if (dirtyRef.current) savePatch({ episodes: draft.episodes }) } }),
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost dc-btn-danger', onClick: () => { const list = draft.episodes.filter((_, i) => i !== idx); savePatch({ episodes: list }) } }, '删除')),
          h('textarea', { className: 'dc-textarea', placeholder: '本集梗概', value: ep.summary, onChange: e => { const list = [...draft.episodes]; list[idx] = { ...ep, summary: e.target.value }; dirtyRef.current = true; setDraft({ ...draft, episodes: list }) }, onBlur: () => { if (dirtyRef.current) savePatch({ episodes: draft.episodes }) } }),
          h('textarea', { className: 'dc-textarea', style: { minHeight: 110 }, placeholder: '剧本正文（场次、景别、动作、台词）', value: ep.scriptText, onChange: e => { const list = [...draft.episodes]; list[idx] = { ...ep, scriptText: e.target.value }; dirtyRef.current = true; setDraft({ ...draft, episodes: list }) }, onBlur: () => { if (dirtyRef.current) savePatch({ episodes: draft.episodes }) } }))),
        h('button', { className: 'dc-btn dc-btn-sm', onClick: () => { const list = [...(draft.episodes || []), { id: '', title: `第 ${(draft.episodes?.length || 0) + 1} 集`, summary: '', scriptText: '' }]; savePatch({ episodes: list }) } }, '+ 新增一集'),

        h('label', { className: 'dc-small dc-muted' }, '整本剧本稿'),
        h('textarea', { className: 'dc-textarea', style: { minHeight: 130 }, value: draft.scriptText || '', onChange: e => { dirtyRef.current = true; setDraft({ ...draft, scriptText: e.target.value }) }, onBlur: () => { if (dirtyRef.current) savePatch({ scriptText: draft.scriptText }) } }),

        genOpen ? h(Modal, {
          title: 'AI 编剧：生成 / 重写剧本', onClose: () => setGenOpen(false),
          footer: [h('button', { key: 'c', className: 'dc-btn', onClick: () => setGenOpen(false) }, '取消'), h('button', { key: 'g', className: 'dc-btn dc-btn-primary', onClick: runGenerate }, '开始创作')],
        },
          h('div', { className: 'dc-small dc-muted' }, '模型将输出故事梗概、角色外貌锚点、场景设定与分集剧本。修改剧本会暂停已确认的制作阶段，直到重新确认。'),
          h('label', { className: 'dc-small dc-muted' }, '分集数量'), h('input', { className: 'dc-input', type: 'number', min: 1, max: 20, value: epCount, onChange: e => setEpCount(Number(e.target.value)) }),
          h('label', { className: 'dc-small dc-muted' }, '补充创作要求'), h('textarea', { className: 'dc-textarea', value: genPrompt, onChange: e => setGenPrompt(e.target.value), placeholder: '如：双女主复仇线，每集结尾留反转钩子，结局温暖治愈' })) : null,
      )
    }

    // ---- Storyboard panel -----------------------------------------------------
    function StoryboardPanel({ data, refresh, notify, addRef, onSelectShot, selectedShotId }) {
      const p = data.project
      const [busy, setBusy] = useState(false)
      const [editShot, setEditShot] = useState(null)
      const [videoModes, setVideoModes] = useState({})

      const doAction = async (fn, msg) => {
        setBusy(true)
        try {
          const r = await fn()
          await refresh()
          if (r?.confirmationRequired) notify('已生成付费生产确认卡 → 请在右侧确认区点击「继续」')
          else if (msg) notify(msg)
          else if (r?.started) notify('任务已启动，可在右侧「任务」或顶部查看进度')
          return r
        } catch (e) { notify(e.message, true) } finally { setBusy(false) }
      }

      const resolveMedia = (assetId) => data.assets.find(a => a.id === assetId)
      return h('div', { className: 'dc-col' },
        h('div', { className: 'dc-row dc-wrap' },
          h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', disabled: busy, onClick: () => doAction(() => rpc('generateStoryboard', { projectId: p.id, mode: p.storyboard.length ? 'replace' : 'replace' }), '分镜已拆分') }, '✨ AI 拆分分镜'),
          h('button', { className: 'dc-btn dc-btn-sm', disabled: busy, onClick: () => doAction(() => rpc('generateBatchShotImages', { projectId: p.id })) }, '批量分镜图'),
          h('button', { className: 'dc-btn dc-btn-sm', disabled: busy, onClick: () => doAction(() => rpc('generateBatchShotVideos', { projectId: p.id })) }, '批量视频')),
        !p.storyboard.length ? h('div', { className: 'dc-card dc-muted dc-small', style: { textAlign: 'center' } }, '暂无分镜。先准备剧本，然后点击「AI 拆分分镜」。') : null,
        p.storyboard.map(shot => {
          const imgA = resolveMedia(shot.imageAssetId)
          const vidA = resolveMedia(shot.videoAssetId)
          const previewAsset = vidA || imgA
          return h('div', { key: shot.id, className: 'dc-card', style: { padding: 9, borderColor: selectedShotId === shot.id ? 'var(--dsw-alias-brand-primary,#247bbf)' : undefined, cursor: 'pointer' }, onClick: () => onSelectShot(shot) },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
              h('div', { className: 'dc-bold', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, `#${shot.index} ${shot.title}`),
              h('div', { className: 'dc-row' },
                h('span', { className: 'dc-pill' }, `${shot.durationSec}s · ${shot.shotType}`),
                h('span', { className: `dc-pill ${shot.videoAssetId ? 'dc-pill-green' : shot.imageAssetId ? 'dc-pill-blue' : ''}` }, shot.videoAssetId ? '已出片' : shot.imageAssetId ? '已出图' : shot.status))),
            h('div', { style: { marginTop: 6 } }, h(MediaThumb, { asset: previewAsset || { name: shot.title, kind: 'image', url: '' }, shot: vidA ? { videoUrl: vidA.url, poster: imgA?.url } : null, height: 120 })),
            h('div', { className: 'dc-small dc-muted', style: { marginTop: 5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } }, `${shot.cameraMovement}｜${shot.description || shot.imagePrompt}`),
            shot.subtitle ? h('div', { className: 'dc-tiny', style: { marginTop: 3, color: 'var(--dsw-alias-label-primary,#333)' } }, `字幕：${shot.subtitle}`) : null,
            h('div', { className: 'dc-row dc-wrap', style: { marginTop: 7 }, onClick: e => e.stopPropagation() },
              h('button', { className: 'dc-btn dc-btn-sm', disabled: busy, onClick: () => doAction(() => rpc('generateShotImage', { projectId: p.id, shotId: shot.id })) }, shot.imageAssetId ? '重做图' : '分镜图'),
              h('select', { className: 'dc-select', style: { width: 76, padding: '3px 4px', fontSize: 11 }, value: videoModes[shot.id] || 'auto', onChange: e => setVideoModes({ ...videoModes, [shot.id]: e.target.value }), title: '视频生成模式' },
                h('option', { value: 'auto' }, '自动'), h('option', { value: 'r2v' }, 'R2V'), h('option', { value: 'i2v' }, 'I2V'), h('option', { value: 't2v' }, 'T2V')),
              h('button', { className: 'dc-btn dc-btn-sm', disabled: busy, onClick: () => doAction(() => rpc('generateShotVideo', { projectId: p.id, shotId: shot.id, mode: videoModes[shot.id] === 'auto' ? undefined : videoModes[shot.id] })) }, shot.videoAssetId ? '重做视频' : '生成视频'),
              h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: () => setEditShot({ ...shot }) }, '编辑'),
              h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: () => addRef({ type: 'shot', id: shot.id, label: `@#${shot.index} ${shot.title}` }) }, '@'),
              h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost dc-btn-danger', onClick: async () => { await rpc('deleteShot', { projectId: p.id, shotId: shot.id }); refresh() } }, '删')),
          )
        }),
        editShot ? h(ShotEditModal, { shot: editShot, data, onClose: () => setEditShot(null), onSaved: async () => { setEditShot(null); await refresh() }, notify }) : null,
      )
    }

    function ShotEditModal({ shot, data, onClose, onSaved, notify }) {
      const [f, setF] = useState(shot)
      const set = (k, v) => setF(prev => ({ ...prev, [k]: v }))
      const toggleRef = (aid) => {
        const cur = f.refAssetIds || []
        set('refAssetIds', cur.includes(aid) ? cur.filter(x => x !== aid) : [...cur, aid])
      }
      return h(Modal, {
        title: `编辑镜头 #${shot.index} — ${shot.title}`, onClose, width: 760,
        footer: [
          h('button', { key: 'c', className: 'dc-btn', onClick: onClose }, '取消'),
          h('button', { key: 's', className: 'dc-btn dc-btn-primary', onClick: async () => {
            try { await rpc('updateShot', { projectId: data.project.id, shotId: shot.id, patch: f }); onSaved() }
            catch (e) { notify(e.message, true) }
          } }, '保存镜头'),
        ],
      },
        h('div', { className: 'dc-form-grid' },
          h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '标题'), h('input', { className: 'dc-input', value: f.title, onChange: e => set('title', e.target.value) })),
          h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '时长 (秒)'), h('input', { className: 'dc-input', type: 'number', min: 1, max: 30, value: f.durationSec, onChange: e => set('durationSec', Number(e.target.value)) })),
          h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '景别'), h('input', { className: 'dc-input', value: f.shotType, onChange: e => set('shotType', e.target.value) })),
          h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '运镜'), h('input', { className: 'dc-input', value: f.cameraMovement, onChange: e => set('cameraMovement', e.target.value) }))),
        h('label', { className: 'dc-small dc-muted' }, '画面描述'), h('textarea', { className: 'dc-textarea', value: f.description, onChange: e => set('description', e.target.value) }),
        h('label', { className: 'dc-small dc-muted' }, '分镜图提示词 (imagePrompt)'), h('textarea', { className: 'dc-textarea', value: f.imagePrompt, onChange: e => set('imagePrompt', e.target.value) }),
        h('label', { className: 'dc-small dc-muted' }, '视频运动提示词 (videoPrompt)'), h('textarea', { className: 'dc-textarea', value: f.videoPrompt, onChange: e => set('videoPrompt', e.target.value) }),
        h('div', { className: 'dc-form-grid' },
          h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '台词'), h('textarea', { className: 'dc-textarea', value: f.dialogue, onChange: e => set('dialogue', e.target.value) })),
          h('label', { className: 'dc-col' }, h('span', { className: 'dc-small dc-muted' }, '屏幕字幕（简洁无表情）'), h('textarea', { className: 'dc-textarea', value: f.subtitle, onChange: e => set('subtitle', e.target.value) }))),
        h('div', null,
          h('div', { className: 'dc-small dc-muted', style: { marginBottom: 6 } }, '指定参考资产（顺序规则：storyboard → lineup → character → scene → prop）'),
          h('div', { className: 'dc-row dc-wrap' },
            data.assets.filter(a => a.kind === 'image').map(a => h('button', { key: a.id, className: `dc-btn dc-btn-sm ${(f.refAssetIds || []).includes(a.id) ? 'dc-btn-primary' : ''}`, onClick: () => toggleRef(a.id) }, `${(f.refAssetIds || []).includes(a.id) ? '✓ ' : ''}${a.name.slice(0, 12)}`)))),
        h('div', { className: 'dc-small dc-muted' }, '提示：分镜拆分与镜头说明调整不会触发剧本重新确认。'))
    }

    // ---- Assets & source intelligence panel ----------------------------------
    function AssetsPanel({ data, refresh, notify, addRef, onSelectAsset }) {
      const p = data.project
      const [filter, setFilter] = useState('')
      const [q, setQ] = useState('')
      const [pathVal, setPathVal] = useState('')
      const [urlVal, setUrlVal] = useState('')
      const [busy, setBusy] = useState(false)
      const fileRef = useRef(null)

      const assets = data.assets.filter(a => (!filter || a.kind === filter) && (!q || `${a.name} ${a.prompt} ${a.analysis?.summary || ''}`.toLowerCase().includes(q.toLowerCase())))

      const uploadFiles = async (files) => {
        setBusy(true)
        try {
          for (const f of files) await uploadAssetFile(p.id, f)
          await refresh()
          notify(`已导入 ${files.length} 个素材`)
        } catch (e) { notify(e.message, true) } finally { setBusy(false) }
      }

      return h('div', { className: 'dc-col' },
        h('div', {
          onDragOver: e => e.preventDefault(),
          onDrop: e => { e.preventDefault(); uploadFiles(Array.from(e.dataTransfer.files || [])) },
          style: { padding: 12, border: '1.5px dashed var(--dsw-alias-border-l2,#cbd5e1)', borderRadius: 8, textAlign: 'center' },
        },
          h('div', { className: 'dc-small dc-muted', style: { marginBottom: 8 } }, busy ? '正在导入素材…' : '拖拽文件到此，或点击选择本地素材'),
          h('div', { className: 'dc-row', style: { justifyContent: 'center' } },
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', onClick: () => fileRef.current?.click() }, '+ 上传素材'),
            h('input', { ref: fileRef, type: 'file', multiple: true, style: { display: 'none' }, onChange: e => { uploadFiles(Array.from(e.target.files || [])); e.target.value = '' } }),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => { setBusy(true); await rpc('analyzeSources', { projectId: p.id }).catch(e => notify(e.message, true)); await refresh(); setBusy(false); notify('素材理解完成') } }, '✨ 理解全部素材'))),
        h('div', { className: 'dc-row' },
          h('input', { className: 'dc-input', value: pathVal, onChange: e => setPathVal(e.target.value), placeholder: '本地路径或文件夹' }),
          h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => {
            if (!pathVal.trim()) return
            try {
              const r = await rpc('importAssetFromPath', { projectId: p.id, filePath: pathVal.trim() }).catch(() => rpc('importAssetFromFolder', { projectId: p.id, folderPath: pathVal.trim() }))
              setPathVal(''); await refresh(); notify('导入成功')
              void r
            } catch (e) { notify(e.message, true) }
          } }, '导入路径')),
        h('div', { className: 'dc-row' },
          h('input', { className: 'dc-input', value: urlVal, onChange: e => setUrlVal(e.target.value), placeholder: 'https://… 公网素材链接' }),
          h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => {
            try { await rpc('importAssetFromUrl', { projectId: p.id, url: urlVal.trim() }); setUrlVal(''); await refresh(); notify('链接素材已下载') }
            catch (e) { notify(e.message, true) }
          } }, '下载')),

        h('div', { className: 'dc-row dc-wrap' },
          [['', '全部'], ['video', '视频'], ['image', '图片'], ['audio', '音频']].map(([v, l]) => h('button', { key: v, className: `dc-btn dc-btn-sm ${filter === v ? 'dc-btn-primary' : ''}`, onClick: () => setFilter(v) }, l)),
          h('input', { className: 'dc-input dc-grow', style: { minWidth: 90 }, placeholder: '检索标签/摘要', value: q, onChange: e => setQ(e.target.value) })),

        h('div', { className: 'dc-grid-2' },
          assets.map(a => h('div', { key: a.id, className: 'dc-card', style: { padding: 7 } },
            h('div', { onClick: () => onSelectAsset(a), style: { cursor: 'pointer' } }, h(MediaThumb, { asset: a, height: 86 })),
            h('div', { className: 'dc-small dc-bold', style: { marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, title: a.name }, a.name),
            a.durationSec ? h('div', { className: 'dc-tiny dc-muted' }, `${a.durationSec.toFixed(1)}s ${a.width ? `· ${a.width}×${a.height}` : ''}`) : null,
            a.analysis?.summary ? h('div', { className: 'dc-tiny dc-muted', style: { marginTop: 3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } }, a.analysis.summary) : null,
            h('div', { className: 'dc-row dc-wrap', style: { marginTop: 5 } },
              h('button', { className: 'dc-btn dc-btn-sm', title: '引用到 Agent 上下文', onClick: () => addRef({ type: 'asset', id: a.id, label: `@${a.name.slice(0, 10)}` }) }, '@'),
              (a.kind === 'video' || a.kind === 'image') ? h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => {
                await rpc('applyTimelineOps', { projectId: p.id, ops: [{ type: 'addClip', assetId: a.id, duration: a.kind === 'image' ? 4 : Math.min(a.durationSec || 8, 10) }] })
                await refresh(); notify('已加入时间线')
              } }, '+时间线') : null,
              a.kind !== 'file' ? h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: async () => { await rpc('analyzeAsset', { assetId: a.id }).then(() => refresh()).catch(e => notify(e.message, true)) } }, '理解') : null,
              h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost dc-btn-danger', onClick: async () => { await rpc('deleteAsset', { projectId: p.id, assetId: a.id }); refresh() } }, '删'))))),
        !assets.length ? h('div', { className: 'dc-small dc-muted', style: { textAlign: 'center', padding: 16 } }, '没有匹配的素材。') : null,
      )
    }

    function SourceIntelPanel({ data, refresh, notify }) {
      const p = data.project
      const [goal, setGoal] = useState(p.goal || '')
      const [dur, setDur] = useState(60)
      const [busy, setBusy] = useState(false)
      const videoAssets = data.assets.filter(a => a.kind === 'video')

      return h('div', { className: 'dc-col' },
        h('div', { className: 'dc-card dc-small dc-muted' }, '素材剪辑闭环：先用 VLM + ASR 理解画面与人声、定位高光时刻，再由 AI 剪辑导演挑选片段编排时间线与字幕。也可在下方手动把高光片段加入时间线。'),
        h('label', { className: 'dc-small dc-muted' }, '剪辑目标'), h('textarea', { className: 'dc-textarea', value: goal, onChange: e => setGoal(e.target.value), placeholder: '如：剪成 1 分钟搞笑猫咪合集，节奏紧凑' }),
        h('label', { className: 'dc-small dc-muted' }, '目标成片时长（秒）'), h('input', { className: 'dc-input', type: 'number', value: dur, onChange: e => setDur(Number(e.target.value)) }),
        h('div', { className: 'dc-row dc-wrap' },
          h('button', { className: 'dc-btn dc-btn-sm', disabled: busy, onClick: async () => {
            setBusy(true)
            try { await rpc('analyzeSources', { projectId: p.id }); await refresh(); notify('素材理解完成') } catch (e) { notify(e.message, true) } finally { setBusy(false) }
          } }, '① 理解素材'),
          h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', disabled: busy, onClick: async () => {
            setBusy(true)
            try { const r = await rpc('planRoughCut', { projectId: p.id, goal, targetDurationSec: dur }); await refresh(); notify(`剪辑方案已生成：新增 ${r.added} 个片段，总时长 ${r.totalDurationSec.toFixed(1)}s`) } catch (e) { notify(e.message, true) } finally { setBusy(false) }
          } }, '② 生成高光剪辑方案')),
        videoAssets.map(a => h('div', { key: a.id, className: 'dc-card', style: { padding: 8 } },
          h('div', { className: 'dc-bold dc-small' }, a.name),
          a.analysis?.summary ? h('div', { className: 'dc-small dc-muted' }, a.analysis.summary) : h('div', { className: 'dc-tiny dc-muted' }, '尚未理解此素材'),
          a.analysis?.transcript ? h('div', { className: 'dc-tiny', style: { marginTop: 4 } }, `人声：${a.analysis.transcript.slice(0, 160)}`) : null,
          (a.analysis?.suggestedSegments || []).map((s, i) => h('div', { key: i, className: 'dc-row', style: { justifyContent: 'space-between', marginTop: 4 } },
            h('span', { className: 'dc-tiny' }, `${s.start}s–${s.end}s · ${s.reason || '高光'}`),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => {
              await rpc('applyTimelineOps', { projectId: p.id, ops: [{ type: 'addClip', assetId: a.id, sourceStart: s.start, duration: Math.max(1, s.end - s.start) }] })
              refresh(); notify('高光片段已加入时间线')
            } }, '+加入'))))),
      )
    }

    // ---- Timeline & preview ---------------------------------------------------
    const TRACKS = [
      { id: 'overlays', label: '文字叠层', color: '#8b5cf6' },
      { id: 'video', label: '主视频轨', color: '#247bbf' },
      { id: 'subtitles', label: '字幕轨', color: '#059669' },
      { id: 'audio', label: '配音配乐', color: '#d97706' },
    ]

    function TimelineEditor({ data, refresh, notify, selection, setSelection, contextRefs, addRef }) {
      const p = data.project
      const tl = p.timeline
      const [playhead, setPlayhead] = useState(0)
      const [inPoint, setInPoint] = useState(0)
      const [outPoint, setOutPoint] = useState(5)
      const [pxPerSec, setPxPerSec] = useState(36)
      const [previewMode, setPreviewMode] = useState('auto')
      const [videoPlaying, setVideoPlaying] = useState(false)
      const videoRef = useRef(null)

      const videoClips = tl.clips.filter(c => c.trackId === 'video').sort((a, b) => a.start - b.start)
      const totalDur = Math.max(1, ...tl.clips.map(c => c.start + c.duration), ...tl.overlays.map(o => o.end), ...tl.subtitles.map(s => s.end))
      const latestRender = data.renders?.[0]

      let activePreview = null
      if (previewMode === 'render' && latestRender) activePreview = { type: 'video', url: latestRender.url, label: '成片预览' }
      if (!activePreview && selection) {
        if (selection.type === 'clip') {
          const c = tl.clips.find(x => x.id === selection.id)
          const a = c && data.assets.find(x => x.id === c.assetId)
          if (a) activePreview = { type: a.kind === 'image' ? 'image' : 'video', url: a.url, label: c.label, trimStart: c.sourceStart }
        } else if (selection.type === 'asset') {
          const a = data.assets.find(x => x.id === selection.id)
          if (a) activePreview = { type: a.kind === 'image' ? 'image' : 'video', url: a.url, label: a.name }
        } else if (selection.type === 'shot') {
          const sh = p.storyboard.find(x => x.id === selection.id)
          const a = sh && data.assets.find(x => x.id === (sh.videoAssetId || sh.imageAssetId))
          if (a) activePreview = { type: a.kind === 'image' ? 'image' : 'video', url: a.url, label: sh.title }
        }
      }
      if (!activePreview) {
        const firstClip = videoClips[0]
        const a = firstClip && data.assets.find(x => x.id === firstClip.assetId)
        if (a) activePreview = { type: a.kind === 'image' ? 'image' : 'video', url: a.url, label: firstClip.label }
      }

      const currentSub = tl.subtitles.find(s => playhead >= s.start && playhead <= s.end)
      const currentOverlays = tl.overlays.filter(o => playhead >= o.start && playhead <= o.end && o.enabled !== false)

      const op = async (ops) => {
        try { await rpc('applyTimelineOps', { projectId: p.id, ops }); await refresh() }
        catch (e) { notify(e.message, true) }
      }

      const selectedClip = selection?.type === 'clip' ? tl.clips.find(c => c.id === selection.id) : null
      const selectedSub = selection?.type === 'subtitle' ? tl.subtitles.find(s => s.id === selection.id) : null
      const selectedOverlay = selection?.type === 'overlay' ? tl.overlays.find(o => o.id === selection.id) : null

      const audioAssets = data.assets.filter(a => a.kind === 'audio')

      return h('div', { className: 'dc-col', style: { height: '100%', minHeight: 0 } },
        // Preview monitor
        h('div', { className: 'dc-card', style: { padding: 8, flexShrink: 0 } },
          h('div', { style: { position: 'relative', width: '100%', maxHeight: '32vh', display: 'flex', justifyContent: 'center', background: '#070b14', borderRadius: 8, overflow: 'hidden' } },
            activePreview
              ? (activePreview.type === 'image'
                  ? h('img', { src: activePreview.url, style: { maxWidth: '100%', maxHeight: '32vh', objectFit: 'contain' }, alt: '' })
                  : h('video', { key: activePreview.url, ref: videoRef, src: activePreview.url, controls: true, style: { maxWidth: '100%', maxHeight: '32vh' }, onTimeUpdate: (e) => { if (previewMode !== 'render') setPlayhead(e.currentTarget.currentTime + (activePreview.trimStart || 0)) } }))
              : h('div', { style: { padding: 28, textAlign: 'center', color: '#94a3b8' } }, '预览区：选择分镜、素材或时间线片段即可预览；点击「合成成片」生成完整影片'),
            // Clean subtitle overlay preview (transparent bg, shadow, no bubble)
            currentSub ? h('div', { style: { position: 'absolute', bottom: 18, left: '10%', right: '10%', textAlign: 'center', color: '#fff', fontSize: 15, fontWeight: 500, textShadow: '0 1px 2px rgba(0,0,0,.85), 0 0 3px rgba(0,0,0,.7)', pointerEvents: 'none', background: 'transparent' } }, currentSub.text) : null,
            currentOverlays.filter(o => o.type !== 'image').map(o => h('div', { key: o.id, style: { position: 'absolute', top: o.y !== undefined ? `${o.y * 100}%` : '12%', left: '10%', right: '10%', textAlign: 'center', fontSize: Math.max(12, (o.fontSize || 28) * 0.6), color: o.color || '#fff', fontWeight: 700, textShadow: '0 2px 4px rgba(0,0,0,.8)', pointerEvents: 'none' } }, o.text))),
          h('div', { className: 'dc-row dc-wrap', style: { marginTop: 6 } },
            h('span', { className: 'dc-small dc-muted' }, `播放头 ${playhead.toFixed(2)}s / 总时长 ${totalDur.toFixed(1)}s`),
            h('button', { className: `dc-btn dc-btn-sm ${previewMode === 'render' && latestRender ? 'dc-btn-primary' : ''}`, disabled: !latestRender, onClick: () => setPreviewMode(previewMode === 'render' ? 'auto' : 'render') }, previewMode === 'render' ? '返回方案预览' : '查看合成成片'),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: () => { setInPoint(playhead); setOutPoint(Math.min(totalDur, playhead + 3)) } }, '设为入点'),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: () => setOutPoint(Math.max(inPoint + 0.2, playhead)) }, '设为出点'),
            h('span', { className: 'dc-tiny dc-muted' }, `${inPoint.toFixed(1)} – ${outPoint.toFixed(1)}s`),
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', onClick: () => addRef({ type: 'range', start: inPoint, end: outPoint, label: `区间 ${inPoint.toFixed(1)}–${outPoint.toFixed(1)}s` }) }, '+ 引用区间'),
            h('span', { className: 'dc-grow' }),
            h('input', { type: 'range', min: 14, max: 90, value: pxPerSec, onChange: e => setPxPerSec(Number(e.target.value)), title: '时间线缩放', style: { width: 70 } }))),

        // Multi-track timeline
        h('div', { className: 'dc-tl-wrap', style: { flex: '1 1 auto', minHeight: 165 } },
          h('div', { className: 'dc-tl-inner', style: { width: Math.max(600, (totalDur + 10) * pxPerSec) } },
            h('div', { style: { height: 24, marginLeft: 66, position: 'relative', borderBottom: '1px solid var(--dsw-alias-border-l1,#e2e8f0)', cursor: 'crosshair' }, onClick: (e) => { const rect = e.currentTarget.getBoundingClientRect(); setPlayhead(Math.max(0, (e.clientX - rect.left) / pxPerSec)) } },
              Array.from({ length: Math.ceil(totalDur + 8) }, (_, i) => i).map(s => h('div', { key: s, style: { position: 'absolute', left: s * pxPerSec, top: 0, fontSize: 10, color: 'var(--dsw-alias-label-secondary,#888)', borderLeft: '1px solid rgba(128,128,128,.25)', height: s % 5 === 0 ? '100%' : '45%', paddingLeft: 2 } }, s % 5 === 0 ? `${s}s` : '')),
              h('div', { style: { position: 'absolute', left: playhead * pxPerSec, top: 0, bottom: -190, width: 2, background: '#ef4444', pointerEvents: 'none', zIndex: 5 } })),
            TRACKS.map(track => h('div', { key: track.id, style: { position: 'relative', height: 36, marginLeft: 66, marginTop: 4, marginBottom: 2, borderRadius: 5, background: 'var(--dsw-alias-bg-layer-2,rgba(128,128,128,.07))' } },
              h('div', { style: { position: 'absolute', left: -62, top: 8, width: 58, fontSize: 11, color: 'var(--dsw-alias-label-secondary,#666)', whiteSpace: 'nowrap' } }, track.label),
              (track.id === 'video' ? tl.clips.filter(c => c.trackId === 'video')
                : track.id === 'subtitles' ? tl.subtitles
                : track.id === 'overlays' ? tl.overlays
                : tl.audioTracks).map(item => {
                const left = (item.start || 0) * pxPerSec
                const width = Math.max(18, ((item.end !== undefined && track.id !== 'audio' ? item.end - item.start : item.duration || 3)) * pxPerSec)
                const isSel = (track.id === 'video' && selection?.type === 'clip' && selection.id === item.id)
                  || (track.id === 'subtitles' && selection?.type === 'subtitle' && selection.id === item.id)
                  || (track.id === 'overlays' && selection?.type === 'overlay' && selection.id === item.id)
                const type = track.id === 'video' ? 'clip' : track.id === 'subtitles' ? 'subtitle' : track.id === 'overlays' ? 'overlay' : 'audio'
                const label = track.id === 'subtitles' ? item.text : track.id === 'overlays' ? item.text : track.id === 'audio' ? (data.assets.find(a => a.id === item.assetId)?.name || '音频') : item.label
                return h('div', {
                  key: item.id,
                  className: 'dc-clip',
                  style: { position: 'absolute', left, width, height: 30, top: 3, background: track.color, opacity: isSel ? 1 : 0.85, borderColor: isSel ? '#fbbf24' : 'transparent', boxShadow: isSel ? '0 0 0 2px rgba(251,191,36,.4)' : undefined },
                  title: `${label} (${(item.start || 0).toFixed(1)}s)`,
                  onClick: (e) => { e.stopPropagation(); setSelection({ type, id: item.id }); addRef({ type, id: item.id, label: label?.slice(0, 12) || type }) },
                }, label)
              }))))),

        // Element detail inspector
        h('div', { className: 'dc-card', style: { padding: 8, flexShrink: 0 } },
          selectedClip ? h('div', { className: 'dc-row dc-wrap' },
            h('span', { className: 'dc-bold dc-small' }, selectedClip.label),
            h('span', { className: 'dc-small dc-muted' }, '时长'), h('input', { className: 'dc-input', type: 'number', step: 0.5, style: { width: 64 }, defaultValue: selectedClip.duration, onBlur: e => op([{ type: 'updateClip', clipId: selectedClip.id, duration: Number(e.target.value) }]) }),
            h('span', { className: 'dc-small dc-muted' }, '源起点'), h('input', { className: 'dc-input', type: 'number', step: 0.5, style: { width: 64 }, defaultValue: selectedClip.sourceStart, onBlur: e => op([{ type: 'updateClip', clipId: selectedClip.id, sourceStart: Number(e.target.value) }]) }),
            h('span', { className: 'dc-small dc-muted' }, '音量'), h('input', { className: 'dc-input', type: 'number', step: 0.1, min: 0, max: 3, style: { width: 56 }, defaultValue: selectedClip.volume ?? 1, onBlur: e => op([{ type: 'updateClip', clipId: selectedClip.id, volume: Number(e.target.value) }]) }),
            h('button', { className: `dc-btn dc-btn-sm ${selectedClip.transitionIn ? 'dc-btn-primary' : ''}`, onClick: () => op([{ type: 'updateClip', clipId: selectedClip.id, transitionIn: !selectedClip.transitionIn }]) }, '淡入转场'),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: () => op([{ type: 'moveClip', clipId: selectedClip.id, index: Math.max(0, videoClips.findIndex(c => c.id === selectedClip.id) - 1) }]) }, '前移'),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: () => op([{ type: 'splitClip', clipId: selectedClip.id, atTime: playhead }]) }, '分割'),
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-danger', onClick: () => { op([{ type: 'removeClip', clipId: selectedClip.id }]); setSelection(null) } }, '删除')) : null,
          selectedSub ? h('div', { className: 'dc-row dc-wrap' },
            h('span', { className: 'dc-small dc-muted' }, '字幕文案'),
            h('input', { className: 'dc-input dc-grow', defaultValue: selectedSub.text, onBlur: e => op([{ type: 'updateSubtitle', subtitleId: selectedSub.id, text: e.target.value }]) }),
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-danger', onClick: () => { op([{ type: 'removeSubtitle', subtitleId: selectedSub.id }]); setSelection(null) } }, '删除')) : null,
          selectedOverlay ? h('div', { className: 'dc-row dc-wrap' },
            h('span', { className: 'dc-small dc-muted' }, '叠层文字'),
            h('input', { className: 'dc-input dc-grow', defaultValue: selectedOverlay.text, onBlur: e => op([{ type: 'updateOverlay', overlayId: selectedOverlay.id, text: e.target.value }]) }),
            h('span', { className: 'dc-small dc-muted' }, '字号'), h('input', { className: 'dc-input', type: 'number', style: { width: 56 }, defaultValue: selectedOverlay.fontSize || 30, onBlur: e => op([{ type: 'updateOverlay', overlayId: selectedOverlay.id, fontSize: Number(e.target.value) }]) }),
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-danger', onClick: () => { op([{ type: 'removeOverlay', overlayId: selectedOverlay.id }]); setSelection(null) } }, '删除')) : null,
          !selectedClip && !selectedSub && !selectedOverlay ? h('div', { className: 'dc-row dc-wrap' },
            h('span', { className: 'dc-small dc-muted' }, '点击时间线元素可精修并自动加入 Agent 上下文；'),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: () => { op([{ type: 'addSubtitle', text: '新字幕', start: playhead, end: playhead + 3 }]); notify('已在播放头处添加字幕') } }, '+ 字幕'),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: () => { op([{ type: 'addOverlay', text: '标题文字', start: playhead, end: playhead + 4 }]); notify('已添加文字叠层') } }, '+ 文字动效'),
            audioAssets.length ? h('select', { className: 'dc-select', style: { width: 160 }, defaultValue: '', onChange: e => { if (e.target.value) op([{ type: 'addAudio', assetId: e.target.value, start: playhead, kind: 'music', volume: 0.5 }]) } },
              h('option', { value: '' }, '+ 配乐/音频…'), audioAssets.map(a => h('option', { key: a.id, value: a.id }, a.name))) : null) : null),
        void videoPlaying,
      )
    }

    // ---- Right panel: AgentDock, Production confirmations, Decision tray, Tasks
    function RightPanel({ data, refresh, contextRefs, removeRef, addRef, notify, onJumpLocator, externalTab, setExternalTab }) {
      const p = data.project
      const [tab, setTab] = useState(externalTab || 'agent')
      const [input, setInput] = useState('')
      const [mentionOpen, setMentionOpen] = useState(false)
      const [busy, setBusy] = useState(false)
      const endRef = useRef(null)

      useEffect(() => { if (externalTab) setTab(externalTab) }, [externalTab])
      const reviews = data.reviews || []
      const pendingReviews = reviews.filter(r => r.status === 'pending')
      const pendingCards = (data.confirmations || []).filter(c => c.status === 'pending')
      const jobs = data.jobs || []
      const chatRunning = jobs.some(j => j.type === 'agent_chat' && (j.status === 'running' || j.status === 'queued'))
      const chat = data.chat || []

      useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [chat.length])

      const sendMessage = async (text) => {
        const msg = (text || input).trim()
        if (!msg || chatRunning) return
        setInput(''); setMentionOpen(false)
        try {
          await rpc('startAgentChat', { projectId: p.id, message: msg, contextRefs })
          await refresh()
          setTab('agent')
        } catch (e) { notify(e.message, true) }
      }

      const decideCard = async (cardId, decision) => {
        setBusy(true)
        try {
          await rpc('decideConfirmation', { confirmationId: cardId, decision })
          await refresh()
          notify(decision === 'approve' ? '已确认并提交生产任务' : '已取消本次生产')
        } catch (e) { notify(e.message, true) } finally { setBusy(false) }
      }

      const decideReviews = async (ids, decision) => {
        try { await rpc('reviewDecision', { projectId: p.id, reviewIds: ids, decision }); await refresh() }
        catch (e) { notify(e.message, true) }
      }

      const mentions = [
        ...p.storyboard.map(s => ({ type: 'shot', id: s.id, label: `@#${s.index} ${s.title}` })),
        ...data.assets.map(a => ({ type: 'asset', id: a.id, label: `@${a.name}` })),
        ...p.timeline.clips.map(c => ({ type: 'clip', id: c.id, label: `@片段 ${c.label}` })),
      ].slice(0, 30)

      return h('div', { className: 'dc-col', style: { height: '100%', minHeight: 0, gap: 8 } },
        // Production confirmation cards always visible above tabs
        pendingCards.length ? h('div', { className: 'dc-col dc-scroll', style: { maxHeight: 260, flexShrink: 0 } },
          pendingCards.map(card => h('div', { key: card.id, className: 'dc-card', style: { borderColor: 'var(--dsw-alias-state-warn-primary,#f59e0b)', background: 'rgba(245,158,11,.08)' } },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
              h('span', { className: 'dc-bold' }, `💰 ${card.title}`),
              h('span', { className: 'dc-pill dc-pill-amber' }, `预估 ¥${card.totalCny.toFixed(2)}`)),
            h('div', { className: 'dc-col', style: { gap: 4, marginTop: 6, maxHeight: 100, overflow: 'auto' } },
              card.items.map((it, i) => h('div', { key: i, className: 'dc-tiny dc-row', style: { justifyContent: 'space-between' } },
                h('span', { className: 'dc-grow', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, `${it.label} (${it.model})`),
                h('span', { className: 'dc-muted' }, `¥${(it.estimatedCost?.totalCny || 0).toFixed(2)}`)))),
            h('div', { className: 'dc-tiny dc-muted', style: { marginTop: 6 } }, '费用为按模型公开单价的本地参考估算，实际以服务商账单为准。只有点击「继续」才会提交计费任务。'),
            h('div', { className: 'dc-row', style: { marginTop: 8, justifyContent: 'flex-end' } },
              h('button', { className: 'dc-btn dc-btn-sm', disabled: busy, onClick: () => decideCard(card.id, 'cancel') }, tSafe('取消')),
              h('button', { className: 'dc-btn dc-btn-sm dc-btn-warn', disabled: busy, onClick: () => decideCard(card.id, 'approve') }, '继续'))))) : null,

        h('div', { className: 'dc-tabs' },
          h('button', { className: `dc-tab dc-grow ${tab === 'agent' ? 'dc-tab-active' : ''}`, onClick: () => setTab('agent') }, 'Agent'),
          h('button', { className: `dc-tab dc-grow ${tab === 'review' ? 'dc-tab-active' : ''}`, onClick: () => setTab('review') }, `审阅 ${pendingReviews.length ? `(${pendingReviews.length})` : ''}`),
          h('button', { className: `dc-tab dc-grow ${tab === 'tasks' ? 'dc-tab-active' : ''}`, onClick: () => setTab('tasks') }, '任务')),

        tab === 'agent' ? h('div', { className: 'dc-col dc-grow', style: { minHeight: 0, position: 'relative' } },
          h('div', { className: 'dc-scroll dc-col dc-grow', style: { gap: 8, paddingRight: 4, minHeight: 120 } },
            !chat.length ? h('div', { className: 'dc-small dc-muted', style: { padding: 8 } },
              h('div', { className: 'dc-bold dc-muted', style: { marginBottom: 6 } }, '用自然语言指挥创作：'),
              ['帮我写 3 集悬疑短剧剧本，女主逆袭复仇', '把剧本拆成分镜并设计每个镜头提示词', '只把第二段字幕改得更口语化', '从素材里挑出最精彩的高光片段剪成 60 秒'].map(q => h('div', { key: q, className: 'dc-card', style: { padding: '6px 8px', marginBottom: 6, cursor: 'pointer' }, onClick: () => sendMessage(q) }, q))) : null,
            chat.map((m, i) => h('div', { key: i, className: `dc-bubble ${m.role === 'user' ? 'dc-bubble-user' : ''}`, style: m.error ? { borderColor: 'var(--dsw-alias-state-error-primary,#dc2626)' } : undefined },
              m.content,
              m.toolLog?.length ? h('div', { className: 'dc-row dc-wrap', style: { marginTop: 6 } }, m.toolLog.map((t, j) => h('span', { key: j, className: `dc-pill ${t.ok ? 'dc-pill-green' : 'dc-pill-red'}`, style: { fontSize: 10 } }, `${t.ok ? '✓' : '×'} ${t.name.replace('creator_', '')}`))) : null)),
            chatRunning ? h('div', { className: 'dc-row dc-small dc-muted' }, h('span', { className: 'dc-pill dc-pill-blue' }, 'Agent 思考与执行中…'), h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => { for (const j of jobs.filter(j => j.type === 'agent_chat' && j.status === 'running')) await rpc('cancelJob', { jobId: j.id }); refresh() } }, '停止')) : null,
            h('div', { ref: endRef })),

          contextRefs.length ? h('div', { className: 'dc-row dc-wrap', style: { gap: 4 } },
            contextRefs.map((r, i) => h('span', { key: i, className: 'dc-chip' }, r.label || r.type, h('button', { onClick: () => removeRef(i) }, '×')))) : null,

          mentionOpen ? h('div', { className: 'dc-mention-menu' },
            mentions.map(m => h('div', { key: m.label + m.id, className: 'dc-mention-item', onClick: () => { addRef(m); setMentionOpen(false); setInput(v => v.replace(/@$/, '')) } }, m.label))) : null,

          h('div', { className: 'dc-row', style: { alignItems: 'flex-end' } },
            h('button', { className: `dc-btn dc-btn-sm ${mentionOpen ? 'dc-btn-primary' : ''}`, title: '@ 引用项目对象', onClick: () => setMentionOpen(!mentionOpen) }, '@'),
            h('textarea', {
              className: 'dc-textarea dc-grow', style: { minHeight: 54, maxHeight: 140 },
              placeholder: '输入修改意图，@ 引用对象，Enter 发送（Shift+Enter 换行）',
              value: input,
              onChange: (e) => { setInput(e.target.value); setMentionOpen(e.target.value.endsWith('@')) },
              onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } else if (e.key === 'Escape') setMentionOpen(false) },
            }),
            h('button', { className: 'dc-btn dc-btn-primary', disabled: chatRunning || !input.trim(), onClick: () => sendMessage() }, '发送'))) : null,

        tab === 'review' ? h('div', { className: 'dc-col dc-scroll dc-grow', style: { minHeight: 0 } },
          pendingReviews.length ? h('div', { className: 'dc-row' },
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary dc-grow', onClick: () => decideReviews(pendingReviews.map(r => r.id), 'keep') }, `全部保留 (${pendingReviews.length})`),
            h('button', { className: 'dc-btn dc-btn-sm dc-grow', onClick: () => decideReviews(pendingReviews.map(r => r.id), 'undo') }, '全部撤销')) : null,
          !reviews.length ? h('div', { className: 'dc-small dc-muted', style: { padding: 12, textAlign: 'center' } }, '决策托盘为空。Agent 生成的媒体与修改的文本会进入这里，由你决定保留或撤销；你手动编辑的内容直接生效。') : null,
          reviews.map(r => h('div', { key: r.id, className: 'dc-card', style: { padding: 9, opacity: r.status !== 'pending' ? 0.65 : 1 } },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
              h('span', { className: 'dc-bold dc-small' }, r.title),
              h('span', { className: `dc-pill ${r.status === 'pending' ? 'dc-pill-amber' : r.status === 'kept' ? 'dc-pill-green' : 'dc-pill-red'}` }, r.status === 'pending' ? '待审阅' : r.status === 'kept' ? '已保留' : '已撤销')),
            r.summary ? h('div', { className: 'dc-tiny dc-muted', style: { marginTop: 2 } }, r.summary) : null,
            r.kind === 'media' && r.asset?.url ? h('div', { style: { marginTop: 6 } },
              r.asset.kind === 'video'
                ? h('video', { src: r.asset.url, controls: true, style: { width: '100%', borderRadius: 6, maxHeight: 170, background: '#000' } })
                : h('img', { src: r.asset.url, style: { width: '100%', borderRadius: 6, maxHeight: 170, objectFit: 'contain', background: '#0f172a' } })) : null,
            r.kind === 'text' ? h('div', { className: 'dc-col', style: { marginTop: 6, gap: 4 } },
              h('div', { className: 'dc-tiny dc-muted' }, '修改前'),
              h('div', { className: 'dc-diff-pre' }, (r.beforeText || '（空）').slice(0, 1200)),
              h('div', { className: 'dc-tiny dc-muted' }, '修改后'),
              h('div', { className: 'dc-diff-pre', style: { borderColor: 'rgba(16,185,129,.4)' } }, (r.afterText || '（空）').slice(0, 1200))) : null,
            h('div', { className: 'dc-row', style: { marginTop: 8, justifyContent: 'space-between' } },
              h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: () => onJumpLocator(r.locator) }, '查看原文位置'),
              r.status === 'pending' ? h('div', { className: 'dc-row' },
                h('button', { className: 'dc-btn dc-btn-sm', onClick: () => decideReviews([r.id], 'undo') }, '撤销'),
                h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', onClick: () => decideReviews([r.id], 'keep') }, '保留')) : null))),
          ) : null,

        tab === 'tasks' ? h('div', { className: 'dc-col dc-scroll dc-grow', style: { minHeight: 0 } },
          data.renders?.length ? h('div', { className: 'dc-col' },
            h('div', { className: 'dc-section-title' }, '成片与导出'),
            data.renders.slice(0, 5).map(r => h('div', { key: r.id, className: 'dc-card', style: { padding: 8 } },
              h('div', { className: 'dc-small dc-bold' }, `${r.status === 'done' ? '✓' : '…'} ${r.title}`),
              h('div', { className: 'dc-tiny dc-muted' }, `${fmtDate(r.createdAt)}${r.durationSec ? ` · ${r.durationSec.toFixed(1)}s · ${r.width}×${r.height}` : ''}`),
              r.status === 'done' ? h('div', { className: 'dc-row', style: { marginTop: 6 } },
                h('a', { className: 'dc-btn dc-btn-sm dc-btn-primary', href: `${r.url}?download=1`, download: true }, '下载 MP4'),
                r.srtUrl ? h('a', { className: 'dc-btn dc-btn-sm', href: `${r.url.replace(/\.mp4$/, '.srt')}?download=1`, download: true }, '字幕 SRT') : null) : null))) : null,
          h('div', { className: 'dc-row dc-wrap' },
            h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => { const r = await rpc('exportProject', { projectId: p.id }); window.open(r.url, '_blank') } }, '导出工程包'),
            h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => { await rpc('saveAsTemplate', { projectId: p.id }); notify('已保存为自定义模板') } }, '另存为模板')),
          h('div', { className: 'dc-section-title', style: { marginTop: 6 } }, `后台任务 (${jobs.length})`),
          jobs.map(j => h('div', { key: j.id, className: 'dc-card', style: { padding: 8 } },
            h('div', { className: 'dc-row', style: { justifyContent: 'space-between' } },
              h('span', { className: 'dc-small dc-bold', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, j.label),
              h('span', { className: `dc-pill ${j.status === 'done' ? 'dc-pill-green' : j.status === 'error' ? 'dc-pill-red' : j.status === 'running' ? 'dc-pill-blue' : ''}` }, j.status === 'done' ? '完成' : j.status === 'running' ? `${j.progress}%` : j.status === 'error' ? '失败' : j.status === 'cancelled' ? '已取消' : j.status)),
            h('div', { className: 'dc-bar', style: { marginTop: 5 } }, h('div', { style: { width: `${j.progress || 0}%` } })),
            h('div', { className: 'dc-tiny dc-muted', style: { marginTop: 4 } }, j.error || j.stage),
            (j.status === 'running' || j.status === 'queued') ? h('div', { className: 'dc-row', style: { marginTop: 5, justifyContent: 'flex-end' } },
              h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => { await rpc('cancelJob', { jobId: j.id }); refresh() } }, '停止')) : null)),
      ) : null)
    }

    function tSafe(s) { return s }

    // ---- Workspace ------------------------------------------------------------
    function WorkspaceView({ projectId, autoIntent, onBack, health, onOpenModelConfig, notify, t }) {
      const [data, setData] = useState(null)
      const [leftTab, setLeftTab] = useState('script')
      const [selection, setSelection] = useState(null)
      const [contextRefs, setContextRefs] = useState([])
      const [autoHandled, setAutoHandled] = useState(false)
      const [confirmCancelReview, setConfirmCancelReview] = useState(false)

      const refresh = useCallback(async () => {
        try {
          const snap = await rpc('getProjectSnapshot', { projectId })
          setData(snap)
        } catch (e) { notify(e.message, true) }
      }, [projectId])

      useEffect(() => { refresh() }, [refresh])

      // Live updates via SSE with polling fallback for Electron transport.
      useEffect(() => {
        let es = null
        try {
          es = new EventSource(`${ROOT_ROUTE}/events?projectId=${encodeURIComponent(projectId)}`)
          let timer = null
          es.addEventListener('change', () => {
            clearTimeout(timer)
            timer = setTimeout(refresh, 350)
          })
        } catch { /* EventSource unavailable on bridge */ }
        const poll = setInterval(() => { refresh() }, 2800)
        return () => { if (es) es.close(); clearInterval(poll) }
      }, [projectId, refresh])

      // Auto-start workflow when launched from the Home hero composer.
      useEffect(() => {
        if (!data || autoHandled || !autoIntent) return
        setAutoHandled(true)
        ;(async () => {
          try {
            if (autoIntent.autoKind === 'edit' && data.assets.length) {
              await rpc('analyzeSources', { projectId })
              await rpc('planRoughCut', { projectId, goal: autoIntent.autoGoal || '', targetDurationSec: 60 })
            } else if (autoIntent.autoGoal) {
              await rpc('generateScript', { projectId, prompt: autoIntent.autoGoal, episodeCount: 3 })
            }
            await refresh()
          } catch (e) { notify(`Agent 启动提示：${e.message}`, true) }
        })()
      }, [data, autoHandled, autoIntent])

      const addRef = useCallback((ref) => {
        setContextRefs(prev => {
          if (prev.some(r => r.type === ref.type && r.id === ref.id && r.label === ref.label)) return prev
          return [...prev.slice(-24), ref]
        })
      }, [])

      if (!data) return h('div', { style: { padding: 32 } }, '加载项目工作台…')

      const p = data.project
      const runningJobs = (data.jobs || []).filter(j => j.status === 'running' || j.status === 'queued')
      const pendingReviewsCount = (data.reviews || []).filter(r => r.status === 'pending').length

      const onContinueProduction = async () => {
        try {
          const r = await rpc('continueProduction', { projectId })
          await refresh()
          if (r.confirmationRequired) notify('付费生产确认卡已展示在右侧上方，请点击「继续」')
          else if (r.code === 'SCRIPT_CONFIRMATION_REQUIRED' || r.paused) notify(r.reason || '请先确认剧本')
          else notify('已推进下一步制作任务')
        } catch (e) { notify(e.message, true) }
      }

      return h('div', { className: 'dc-col', style: { height: '100%', minHeight: 0, gap: 0 } },
        // Top bar
        h('div', { className: 'dc-row', style: { padding: '8px 14px', borderBottom: '1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))', flexShrink: 0, gap: 8 } },
          h('button', { className: 'dc-btn dc-btn-sm', onClick: onBack }, '← 项目'),
          h('div', { className: 'dc-col', style: { gap: 0, minWidth: 120, maxWidth: 230 } },
            h('input', { className: 'dc-input', style: { padding: '3px 6px', fontWeight: 600, borderColor: 'transparent', background: 'transparent' }, defaultValue: p.title, onBlur: async (e) => { if (e.target.value !== p.title) { await rpc('updateProject', { projectId: p.id, patch: { title: e.target.value } }); refresh() } } }),
            h('span', { className: 'dc-tiny dc-muted' }, `${t('kind_' + p.kind)} · ${p.ratio} · ${p.resolution}`)),
          // Script stage control
          p.requireScriptConfirmation
            ? (data.scriptAllowed
                ? h('div', { className: 'dc-row' }, h('span', { className: 'dc-pill dc-pill-green' }, `${t('scriptConfirmedBadge')} v${p.confirmedScriptVersion}`), h('button', { className: 'dc-btn dc-btn-sm', onClick: async () => { await rpc('returnToScript', { projectId: p.id }); refresh() } }, t('returnScript')))
                : h('div', { className: 'dc-row' },
                    h('span', { className: 'dc-pill dc-pill-amber' }, `${t('scriptPendingBadge')} v${p.scriptVersion}`),
                    h('button', { className: 'dc-btn dc-btn-sm dc-btn-warn', onClick: async () => {
                      try { await rpc('confirmScript', { projectId: p.id }); await refresh(); notify('剧本已确认，媒体制作已开放！') } catch (e) { notify(e.message, true) }
                    } }, `✔ ${t('confirmScript')}`)))
            : h('span', { className: 'dc-pill dc-pill-green' }, t('mediaOpenBadge')),

          h('span', { className: 'dc-grow' }),
          h('button', { className: 'dc-btn dc-btn-sm', onClick: onContinueProduction, title: '推进下一个未完成的制作节点' }, `▶ ${t('continueMake')}`),
          h('button', { className: 'dc-btn dc-btn-sm', onClick: onOpenModelConfig }, t('modelConfig')),
          h('button', { className: 'dc-btn dc-btn-sm dc-btn-primary', onClick: async () => {
            try { const r = await rpc('startRender', { projectId: p.id }); notify(`开始合成成片（任务 ${r.job.id.slice(0, 12)}）`); refresh() } catch (e) { notify(e.message, true) }
          } }, `🎞 ${t('renderFinal')}`)),

        // Live progress / status banners
        runningJobs.length ? h('div', { className: 'dc-banner', style: { background: 'rgba(36,123,191,.09)', borderColor: 'rgba(36,123,191,.2)' } },
          runningJobs.slice(0, 3).map(j => h('div', { key: j.id, className: 'dc-row dc-grow', style: { minWidth: 180 } },
            h('span', { className: 'dc-small', style: { whiteSpace: 'nowrap' } }, `${j.label}`),
            h('div', { className: 'dc-bar dc-grow' }, h('div', { style: { width: `${j.progress || 5}%` } })),
            h('span', { className: 'dc-tiny dc-muted' }, `${j.progress || 0}%`),
            h('button', { className: 'dc-btn dc-btn-sm dc-btn-ghost', onClick: async () => { await rpc('cancelJob', { jobId: j.id }); refresh() } }, '停'))),
          runningJobs.length > 3 ? h('span', { className: 'dc-tiny dc-muted' }, `+${runningJobs.length - 3}`) : null) : null,
        !data.scriptAllowed && p.requireScriptConfirmation && p.storyboard.length ? h('div', { className: 'dc-banner' },
          '⏸ 剧本尚未确认或已被修改：当前仅开放剧本与分镜说明编辑，图片/视频生成已暂停。确认剧本后即可恢复（无需重跑已确认的分镜拆分）。') : null,

        // 3-column body
        h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(290px, 350px) minmax(340px, 1fr) minmax(290px, 340px)', flex: 1, minHeight: 0, gap: 0 } },
          // Left column: tabs
          h('div', { className: 'dc-col', style: { borderRight: '1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))', minHeight: 0, padding: 10, gap: 8 } },
            h('div', { className: 'dc-tabs', style: { flexShrink: 0 } },
              [['script', '剧本'], ['storyboard', `分镜(${p.storyboard.length})`], ['assets', `资产(${data.assets.length})`], ['source', '素材剪辑']].map(([k, l]) =>
                h('button', { key: k, className: `dc-tab dc-grow ${leftTab === k ? 'dc-tab-active' : ''}`, onClick: () => setLeftTab(k), style: { padding: '4px 4px', fontSize: 11 } }, l))),
            h('div', { className: 'dc-scroll dc-col dc-grow', style: { minHeight: 0, paddingRight: 2 } },
              leftTab === 'script' ? h(ScriptPanel, { data, refresh, notify }) : null,
              leftTab === 'storyboard' ? h(StoryboardPanel, { data, refresh, notify, addRef, selectedShotId: selection?.type === 'shot' ? selection.id : '', onSelectShot: (sh) => { setSelection({ type: 'shot', id: sh.id }); addRef({ type: 'shot', id: sh.id, label: `@#${sh.index} ${sh.title}` }) } }) : null,
              leftTab === 'assets' ? h(AssetsPanel, { data, refresh, notify, addRef, onSelectAsset: (a) => { setSelection({ type: 'asset', id: a.id }); addRef({ type: 'asset', id: a.id, label: `@${a.name.slice(0, 10)}` }) } }) : null,
              leftTab === 'source' ? h(SourceIntelPanel, { data, refresh, notify }) : null)),

          // Center: preview + timeline + workgraph strip
          h('div', { style: { minHeight: 0, minWidth: 0, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 } },
            // Work graph mini strip
            h('div', { className: 'dc-row dc-wrap', style: { flexShrink: 0, gap: 4 } },
              p.workGraph.slice(0, 12).map((n, i) => h('span', { key: n.key || i, title: n.holdReason || n.label, className: `dc-pill ${n.status === 'done' ? 'dc-pill-green' : n.status === 'running' ? 'dc-pill-blue' : n.status === 'paused' ? 'dc-pill-amber' : ''}`, style: { fontSize: 10, padding: '1px 6px' } },
                `${n.status === 'done' ? '✓' : n.status === 'running' ? '…' : n.status === 'paused' ? '⏸' : '·'} ${n.label.slice(0, 10)}`)),
              p.workGraph.length > 12 ? h('span', { className: 'dc-tiny dc-muted' }, `+${p.workGraph.length - 12} 节点`) : null),
            h('div', { className: 'dc-grow', style: { minHeight: 0 } },
              h(TimelineEditor, { data, refresh, notify, selection, setSelection, contextRefs, addRef }))),

          // Right: AgentDock + confirmations + review + jobs
          h('div', { style: { borderLeft: '1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))', minHeight: 0, padding: 10 } },
            h(RightPanel, {
              data, refresh, contextRefs, addRef,
              removeRef: (idx) => setContextRefs(prev => prev.filter((_, i) => i !== idx)),
              notify,
              onJumpLocator: (loc) => {
                if (!loc) return
                if (loc.tab === 'script') setLeftTab('script')
                else if (loc.tab === 'storyboard') { setLeftTab('storyboard'); if (loc.targetId) setSelection({ type: 'shot', id: loc.targetId }) }
                else if (loc.tab === 'timeline') setSelection(null)
                else if (loc.tab === 'assets') setLeftTab('assets')
              },
            }))),

        pendingReviewsCount > 0 && confirmCancelReview ? null : null,
      )
    }

    // ---- Root app -------------------------------------------------------------
    function CreatorApp({ ctx, t }) {
      const [view, setView] = useState({ name: 'home' })
      const [health, setHealth] = useState(null)
      const [modelModal, setModelModal] = useState(false)
      const [toast, setToast] = useState(null)
      const [, setLocaleTick] = useState(0)

      const notify = useCallback((text, error = false) => setToast({ text, error, ts: Date.now() }), [])
      const loadHealth = useCallback(async () => {
        try { setHealth(await rpc('health')) } catch (e) { notify(`Creator Host 服务不可用: ${e.message}`, true) }
      }, [])

      useEffect(() => { loadHealth() }, [loadHealth])
      useEffect(() => {
        const unsub = ctx.locale?.subscribe ? ctx.locale.subscribe(() => setLocaleTick(n => n + 1)) : undefined
        return () => { if (typeof unsub === 'function') unsub() }
      }, [ctx])

      return h('div', { className: 'dc-root' },
        h('style', null, CSS),
        view.name === 'home'
          ? h(HomeView, {
              t, health: health || { models: {}, settings: { requireProductionConfirmation: true }, llmProviders: [] },
              onOpenProject: (pid, autoIntent) => { setView({ name: 'workspace', projectId: pid, autoIntent }); loadHealth() },
              onOpenModelConfig: () => setModelModal(true),
              notify,
            })
          : h(WorkspaceView, {
              projectId: view.projectId,
              autoIntent: view.autoIntent,
              t,
              health,
              onBack: () => setView({ name: 'home' }),
              onOpenModelConfig: () => setModelModal(true),
              notify,
            }),
        modelModal && health ? h(ModelConfigModal, {
          health,
          onSaved: loadHealth,
          onClose: () => setModelModal(false),
          notify,
        }) : null,
        h(Toast, { toast, onClear: () => setToast(null) }))
    }

    // ---- Sidebar icon ---------------------------------------------------------
    function CreatorSidebarIcon(props) {
      const size = props?.size || 18
      const color = props?.active ? 'var(--dsw-alias-brand-primary,#247bbf)' : 'currentColor'
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, style: { display: 'block' } },
        h('rect', { x: 3, y: 8, width: 18, height: 13, rx: 2.5, fill: props?.active ? color : 'none', stroke: color, strokeWidth: 1.7 }),
        h('path', { d: 'M4 7.5H20L21 3.5L5 2.5L4 7.5Z', stroke: color, strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M8.5 4.5L10 7.2M13 4L14.5 6.7M17 3.7L18.5 6.4', stroke: props?.active ? color : 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { d: 'M10 12L15.5 14.8L10 17.5V12Z', fill: props?.active ? '#fff' : color }))
    }

    function apply(ctx) {
      const t = makeTranslator(ctx)
      try {
        ctx.locale?.register?.(NS, 'zh', STRINGS.zh)
        ctx.locale?.register?.(NS, 'en', STRINGS.en)
      } catch { /* locale registration optional */ }

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id: 'creator', order: 20, label: () => t('panelTitle'),
      }, CreatorSidebarIcon))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: 'creator',
      }, () => h(CreatorApp, { ctx, t })))
    }

    const plugin = { name: NS, inject: ['slots', 'locale', 'layout'], apply }
    // Smoke-test hook: expose internal components only when a test harness asks for them.
    if (globalThis.__DSH_CREATOR_TEST__) {
      plugin.__test = {
        CreatorApp, HomeView, WorkspaceView, ScriptPanel, StoryboardPanel, AssetsPanel,
        SourceIntelPanel, TimelineEditor, RightPanel, ModelConfigModal, makeTranslator,
      }
    }
    return plugin
  },
})

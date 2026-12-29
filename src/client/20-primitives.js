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

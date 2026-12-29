    // ---- workbench: live preview monitor, multi-track timeline, inspector ------
    function createPlayback() {
      const store = createStore({ time: 0, playing: false })
      // Self-reference keeps both `useStore(playback, …)` and `playback.store.set(…)` valid.
      store.store = store
      return store
    }

    function findClipAt(clips, time) {
      for (const clip of clips) {
        if (time >= clip.start && time < clip.start + clip.duration) return clip
      }
      return null
    }

    function nextClipAfter(clips, clip) {
      const index = clips.findIndex(c => c.id === clip.id)
      return index >= 0 && index + 1 < clips.length ? clips[index + 1] : null
    }

    /** Real-time composition of the timeline: video clips, subtitles, overlays and audio tracks. */
    function PreviewMonitor({ data, t, playback, selection, showRendered, onToggleRendered }) {
      const time = useStore(playback, s => s.time)
      const playing = useStore(playback, s => s.playing)
      const tl = data.project.timeline
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])
      const videoClips = useMemo(() => tl.clips.filter(c => c.trackId === 'video').sort((a, b) => a.start - b.start), [tl.clips])
      const duration = useMemo(() => Math.max(1, timelineDuration(tl)), [tl])
      const latestRender = (data.renders || [])[0] || null
      const videoRef = useRef(null)
      const stageRef = useRef(null)
      const audioRefs = useRef({})
      const rafRef = useRef(0)
      const lastTsRef = useRef(0)
      const stallRef = useRef(0)
      const [stageWidth, setStageWidth] = useState(640)
      const [loop, setLoop] = useState(false)

      const liveRef = useRef({})
      liveRef.current = { time, playing, videoClips, duration, assetsById, loop }

      const activeClip = findClipAt(videoClips, time)
      const activeAsset = activeClip ? assetsById[activeClip.assetId] : null
      const activeIsVideo = Boolean(activeAsset && activeAsset.kind === 'video')

      const fallbackAsset = useMemo(() => {
        if (videoClips.length || !selection) return null
        if (selection.type === 'asset') return assetsById[selection.id] || null
        if (selection.type === 'clip') {
          const clip = tl.clips.find(c => c.id === selection.id)
          return clip ? assetsById[clip.assetId] || null : null
        }
        if (selection.type === 'shot') {
          const shot = data.project.storyboard.find(s => s.id === selection.id)
          return shot ? (assetsById[shot.videoAssetId] || assetsById[shot.imageAssetId] || null) : null
        }
        return null
      }, [videoClips.length, selection, assetsById, tl.clips, data.project.storyboard])

      // Playback clock: video clips are driven by the element, everything else by wall time.
      useEffect(() => {
        if (!playing || showRendered) return undefined
        lastTsRef.current = 0
        stallRef.current = 0
        // Where to go once a clip has finished: next clip, loop, or stop at the end.
        const pastEnd = (st, clip, atEnd) => {
          const following = nextClipAfter(st.videoClips, clip)
          if (following) return { time: following.start, stop: false }
          if (st.loop) return { time: 0, stop: false }
          return { time: atEnd, stop: true }
        }
        const step = (ts) => {
          const st = liveRef.current
          const v = videoRef.current
          const clip = findClipAt(st.videoClips, st.time)
          const asset = clip ? st.assetsById[clip.assetId] : null
          const isVideo = Boolean(clip && asset && asset.kind === 'video')
          const videoDriven = Boolean(isVideo && v && v.readyState >= 2 && !v.seeking && !v.error)
          const dt = lastTsRef.current ? Math.min(0.1, (ts - lastTsRef.current) / 1000) : 0
          let next = st.time
          let stop = false
          if (videoDriven) {
            stallRef.current = 0
            const rel = v.currentTime - (clip.sourceStart || 0)
            if (rel >= clip.duration - 0.03) ({ time: next, stop } = pastEnd(st, clip, st.duration))
            else next = clip.start + Math.max(0, rel)
          } else if (!isVideo || (v && v.error)) {
            next = st.time + dt
            if (clip && next >= clip.start + clip.duration) ({ time: next, stop } = pastEnd(st, clip, clip.start + clip.duration))
            else if (!clip && next >= st.duration) {
              if (st.loop) next = 0
              else { next = st.duration; stop = true }
            }
          } else {
            // Waiting for the video element: keep the clock moving if it stalls for too long.
            stallRef.current += dt
            if (stallRef.current > 1.5) {
              next = st.time + dt
              if (next >= clip.start + clip.duration) ({ time: next, stop } = pastEnd(st, clip, clip.start + clip.duration))
            }
          }
          lastTsRef.current = ts
          playback.store.set(stop ? { time: next, playing: false } : { time: next })
          if (!stop) rafRef.current = requestAnimationFrame(step)
        }
        rafRef.current = requestAnimationFrame(step)
        return () => cancelAnimationFrame(rafRef.current)
      }, [playing, showRendered, playback])

      // Keep the video element bound to the active clip and the playhead.
      useEffect(() => {
        const v = videoRef.current
        if (!v || showRendered) return
        if (!activeIsVideo) {
          if (!v.paused) v.pause()
          return
        }
        const src = activeAsset.url
        const desired = (activeClip.sourceStart || 0) + Math.max(0, time - activeClip.start)
        if (v.dataset.src !== src) {
          v.dataset.src = src
          v.src = src
          v.currentTime = desired
        } else if (!v.seeking && Math.abs(v.currentTime - desired) > (playing ? 0.6 : 0.25)) {
          v.currentTime = desired
        }
        v.volume = clamp(activeClip.volume === undefined ? 1 : Number(activeClip.volume), 0, 1)
        v.muted = Boolean(activeClip.muted)
        if (playing) {
          if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}) }
        } else if (!v.paused) {
          v.pause()
        }
      }, [activeIsVideo, activeClip && activeClip.id, activeClip && activeClip.assetId, activeAsset && activeAsset.url, playing, showRendered, time])

      // Voice-over and music tracks follow the playhead.
      useEffect(() => {
        for (const track of tl.audioTracks || []) {
          const el = audioRefs.current[track.id]
          const asset = assetsById[track.assetId]
          if (!el || !asset) continue
          const rel = time - (track.start || 0)
          const span = track.durationSec || asset.durationSec || 0
          const inside = rel >= 0 && (span ? rel < span : true)
          if (!inside || !playing || showRendered) {
            if (!el.paused) el.pause()
            continue
          }
          if (Math.abs(el.currentTime - rel) > 0.3) el.currentTime = rel
          el.volume = clamp(track.volume === undefined ? 0.8 : Number(track.volume), 0, 1)
          if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}) }
        }
      }, [time, playing, showRendered, tl.audioTracks, assetsById])

      useEffect(() => {
        const el = stageRef.current
        if (!el || typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(() => setStageWidth(el.clientWidth || 640))
        observer.observe(el)
        return () => observer.disconnect()
      }, [])

      const togglePlay = () => {
        if (showRendered) return
        if (!playing && time >= duration - 0.05) playback.store.set({ time: 0, playing: true })
        else playback.store.set({ playing: !playing })
      }
      const stepFrame = (dir) => playback.store.set({ playing: false, time: clamp(time + dir / 30, 0, duration) })
      const fullscreen = () => {
        const el = stageRef.current
        if (el && el.requestFullscreen) el.requestFullscreen().catch(() => {})
      }

      const subtitle = (tl.subtitles || []).find(s => time >= s.start && time <= s.end)
      const overlayNodes = (tl.overlays || [])
        .filter(o => o.enabled !== false && time >= o.start && time <= o.end)
        .map(o => h('div', {
          key: o.id, className: 'dc-stage-overlay',
          style: {
            top: o.y !== undefined ? `${clamp(Number(o.y), 0, 0.92) * 100}%` : '14%',
            fontSize: Math.max(11, Math.round((o.fontSize || 30) * stageWidth * 0.0011)),
            color: o.color || '#fff',
          },
        }, o.text))
      const audioNodes = (tl.audioTracks || []).map(track => h('audio', {
        key: track.id, preload: 'auto',
        src: (assetsById[track.assetId] || {}).url || undefined,
        ref: (el) => { if (el) audioRefs.current[track.id] = el; else delete audioRefs.current[track.id] },
      }))

      let stageContent
      if (showRendered && latestRender) {
        stageContent = h('video', { key: 'rendered', src: latestRender.url, controls: true, autoPlay: true, className: 'dc-stage-video' })
      } else {
        const placeholder = h('div', { className: 'dc-stage-placeholder' },
          h(Icon, { name: 'film', size: 26 }),
          h('span', { className: 'dc-small' }, videoClips.length ? (activeClip ? activeClip.label : '—') : t('wb.emptyTimeline', '时间线为空：生成分镜视频或从资产库添加片段后即可预览')),
          activeClip && !activeAsset ? h('span', { className: 'dc-tiny dc-muted' }, '该片段尚未生成画面') : null)
        stageContent = h('div', { className: 'dc-stage-composite' },
          h('video', { ref: videoRef, className: 'dc-stage-video', playsInline: true, preload: 'auto', style: { display: activeIsVideo ? 'block' : 'none' } }),
          activeClip && !activeIsVideo && activeAsset && activeAsset.kind === 'image'
            ? h('img', { src: activeAsset.url, alt: activeClip.label, className: 'dc-stage-image' })
            : null,
          activeClip && !activeIsVideo && !(activeAsset && activeAsset.kind === 'image') ? placeholder : null,
          !videoClips.length ? (fallbackAsset ? h(MediaView, { asset: fallbackAsset, height: '100%' }) : placeholder) : null)
      }

      return h('div', { className: 'dc-monitor' },
        h('div', { className: 'dc-preview-stage', ref: stageRef },
          stageContent,
          !showRendered && subtitle ? h('div', { className: 'dc-stage-subtitle' }, subtitle.text) : null,
          !showRendered ? overlayNodes : null,
          audioNodes),
        h('div', { className: 'dc-transport' },
          h(IconButton, { icon: 'skipStart', title: '回到开头 (Home)', onClick: () => playback.store.set({ time: 0, playing: false }) }),
          h(IconButton, { icon: 'arrowLeft', title: '上一帧 (←)', onClick: () => stepFrame(-1) }),
          h(IconButton, { icon: playing ? 'pause' : 'play', title: '播放 / 暂停 (空格)', variant: 'primary', onClick: togglePlay }),
          h(IconButton, { icon: 'arrowRight', title: '下一帧 (→)', onClick: () => stepFrame(1) }),
          h(IconButton, { icon: 'skipEnd', title: '跳到结尾', onClick: () => playback.store.set({ time: duration, playing: false }) }),
          h('span', { className: 'dc-timecode' }, fmtTime(time, true), h('span', { className: 'dc-muted' }, ` / ${fmtTime(duration, true)}`)),
          h('span', { className: 'dc-spacer' }),
          h(IconButton, { icon: 'refresh', title: '循环播放', active: loop, onClick: () => setLoop(!loop) }),
          h(IconButton, { icon: 'maximize', title: '全屏预览', onClick: fullscreen }),
          latestRender
            ? h(Button, { size: 'sm', icon: 'eye', active: showRendered, onClick: onToggleRendered }, showRendered ? t('wb.backToDraft', '返回方案预览') : t('wb.showRendered', '查看成片'))
            : null))
    }

    function Timeline({ data, t, playback, selection, onSelect, onCommit, onAddRef, canUndo, canRedo, onUndo, onRedo, onRebuild }) {
      const tl = data.project.timeline
      const [px, setPx] = useState(36)
      const [snapOn, setSnapOn] = useState(true)
      const [drag, setDrag] = useState(null)
      const dragRef = useRef(null)
      const contentRef = useRef(null)
      const time = useStore(playback, s => s.time)
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])
      const duration = useMemo(() => Math.max(12, timelineDuration(tl) + 4), [tl])
      const width = duration * px
      const videoClips = useMemo(() => tl.clips.filter(c => c.trackId === 'video').sort((a, b) => a.start - b.start), [tl.clips])
      const audioAssets = useMemo(() => data.assets.filter(a => a.kind === 'audio'), [data.assets])

      const snapTime = useCallback((value, excludeId) => {
        if (!snapOn) return Math.round(value * 100) / 100
        const threshold = 8 / px
        const anchors = [0, time]
        for (const c of tl.clips) { if (c.id !== excludeId) anchors.push(c.start, c.start + c.duration) }
        for (const s of tl.subtitles) { if (s.id !== excludeId) anchors.push(s.start, s.end) }
        let best = value
        let bestDist = threshold
        for (const a of anchors) {
          const dist = Math.abs(a - value)
          if (dist < bestDist) { bestDist = dist; best = a }
        }
        return Math.round(best * 100) / 100
      }, [snapOn, px, time, tl.clips, tl.subtitles])

      const computeDragged = useCallback((kind, init, mode, dx) => {
        if (kind === 'video') {
          if (mode === 'trimL') {
            const delta = clamp(dx, -(init.sourceStart || 0), init.duration - 0.5)
            return { ...init, sourceStart: Math.max(0, (init.sourceStart || 0) + delta), duration: init.duration - delta }
          }
          if (mode === 'trimR') {
            const asset = assetsById[init.assetId]
            const maxDur = asset && asset.durationSec ? Math.max(0.5, asset.durationSec - (init.sourceStart || 0)) : Infinity
            return { ...init, duration: clamp(init.duration + dx, 0.5, maxDur) }
          }
          return init
        }
        const span = (init.end !== undefined ? init.end - init.start : init.duration) || 0
        if (mode === 'move') {
          const start = snapTime(Math.max(0, init.start + dx), init.id)
          return { ...init, start, ...(init.end !== undefined ? { end: start + span } : {}) }
        }
        if (mode === 'trimL') {
          const start = snapTime(clamp(init.start + dx, 0, init.start + span - 0.3), init.id)
          return { ...init, start, ...(init.end !== undefined ? { end: init.end } : {}) }
        }
        const end = snapTime(Math.max(init.start + 0.3, (init.end !== undefined ? init.end : init.start + span) + dx), init.id)
        return { ...init, ...(init.end !== undefined ? { end } : { duration: end - init.start }) }
      }, [snapTime, assetsById])

      const applyDraft = (kind, item) => {
        if (!drag || drag.id !== item.id) return item
        return computeDragged(kind, drag.init, drag.mode, drag.dx)
      }

      const commitDrag = (d) => {
        if (d.kind === 'video' && d.mode === 'move') {
          const pointerTime = d.init.start + d.dx
          const others = videoClips.filter(c => c.id !== d.id)
          let index = 0
          for (const c of others) if (pointerTime > c.start + c.duration / 2) index += 1
          const current = videoClips.findIndex(c => c.id === d.id)
          if (index !== current) onCommit([{ type: 'moveClip', clipId: d.id, index }])
          return
        }
        const next = computeDragged(d.kind, d.init, d.mode, d.dx)
        if (d.kind === 'video') {
          const ops = []
          if (d.mode === 'trimL' && (next.sourceStart !== d.init.sourceStart || next.duration !== d.init.duration)) {
            ops.push({ type: 'updateClip', clipId: d.id, sourceStart: next.sourceStart, duration: next.duration })
          } else if (d.mode === 'trimR' && next.duration !== d.init.duration) {
            ops.push({ type: 'updateClip', clipId: d.id, duration: next.duration })
          }
          if (ops.length) onCommit(ops)
        } else if (d.kind === 'subtitles') {
          if (next.start !== d.init.start || next.end !== d.init.end) onCommit([{ type: 'updateSubtitle', subtitleId: d.id, start: next.start, end: next.end }])
        } else if (d.kind === 'overlays') {
          if (next.start !== d.init.start || next.end !== d.init.end) onCommit([{ type: 'updateOverlay', overlayId: d.id, start: next.start, end: next.end }])
        } else if (d.kind === 'audio') {
          if (next.start !== d.init.start) onCommit([{ type: 'updateAudio', audioId: d.id, start: next.start }])
        }
      }
      const commitRef = useRef(commitDrag)
      commitRef.current = commitDrag

      const beginDrag = (e, item, kind, mode) => {
        e.stopPropagation()
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* capture is best-effort */ }
        const d = { id: item.id, kind, mode, startX: e.clientX, dx: 0, init: cloneJson(item) || item }
        dragRef.current = d
        setDrag(d)
        // Select on press as well, so selection works even when the browser suppresses click after a drag.
        onSelect({ type: typeOf(kind), id: item.id })
      }

      useEffect(() => {
        if (!drag) return undefined
        const onMove = (e) => {
          const d = dragRef.current
          if (!d) return
          d.dx = (e.clientX - d.startX) / px
          setDrag({ ...d })
        }
        const onUp = () => {
          const d = dragRef.current
          dragRef.current = null
          setDrag(null)
          if (!d || Math.abs(d.dx) * px < 3) return
          commitRef.current(d)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        window.addEventListener('pointercancel', onUp)
        window.addEventListener('blur', onUp)
        return () => {
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          window.removeEventListener('pointercancel', onUp)
          window.removeEventListener('blur', onUp)
        }
      }, [drag && drag.id, drag && drag.mode, px])

      const seekTo = useCallback((clientX) => {
        const el = contentRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        playback.store.set({ time: clamp((clientX - rect.left) / px, 0, duration) })
      }, [px, duration, playback])

      const onRulerDown = (e) => {
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* capture is best-effort */ }
        seekTo(e.clientX)
        const onMove = (ev) => seekTo(ev.clientX)
        const onUp = () => {
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          window.removeEventListener('pointercancel', onUp)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        window.addEventListener('pointercancel', onUp)
      }

      const ticks = useMemo(() => {
        const major = px >= 50 ? 1 : px >= 24 ? 2 : 5
        const out = []
        for (let s = 0; s <= Math.ceil(duration); s += 1) {
          if (s % major !== 0 && px < 14) continue
          out.push({ s, major: s % major === 0 })
        }
        return out
      }, [duration, px])

      const dropX = useMemo(() => {
        if (!drag || drag.kind !== 'video' || drag.mode !== 'move') return -1
        const pointerTime = drag.init.start + drag.dx
        const others = videoClips.filter(c => c.id !== drag.id)
        let index = 0
        for (const c of others) if (pointerTime > c.start + c.duration / 2) index += 1
        if (!others.length) return 0
        if (index >= others.length) return others[others.length - 1].start + others[others.length - 1].duration
        return others[index].start
      }, [drag, videoClips])

      const typeOf = (trackKey) => (trackKey === 'subtitles' ? 'subtitle' : trackKey === 'overlays' ? 'overlay' : trackKey === 'audio' ? 'audio' : 'clip')
      const labelOf = (trackKey, item) => {
        if (trackKey === 'subtitles' || trackKey === 'overlays') return item.text
        if (trackKey === 'audio') return (assetsById[item.assetId] || {}).name || '音频'
        return item.label
      }

      const renderItem = (trackKey, item) => {
        const drafted = applyDraft(trackKey, item)
        const type = typeOf(trackKey)
        const start = drafted.start || 0
        const asset = drafted.assetId ? assetsById[drafted.assetId] : null
        const span = trackKey === 'audio'
          ? (drafted.durationSec || (asset && asset.durationSec) || 4)
          : trackKey === 'subtitles' || trackKey === 'overlays'
            ? Math.max(0.3, (drafted.end || 0) - start)
            : Math.max(0.3, drafted.duration || 1)
        const selected = Boolean(selection && selection.type === type && selection.id === item.id)
        const thumb = trackKey === 'video' && asset ? (asset.kind === 'image' ? asset.url : asset.thumbnailUrl || '') : ''
        const label = labelOf(trackKey, drafted)
        return h('div', {
          key: item.id,
          className: cls('dc-clip', `dc-clip-${trackKey}`, selected && 'selected', drag && drag.id === item.id && 'dragging'),
          style: { left: start * px, width: Math.max(18, span * px), backgroundImage: thumb ? `url(${thumb})` : undefined },
          title: `${label} · ${start.toFixed(2)}s – ${(start + span).toFixed(2)}s`,
          onPointerDown: (e) => beginDrag(e, item, trackKey, 'move'),
          onClick: (e) => {
            e.stopPropagation()
            onSelect({ type, id: item.id })
            onAddRef({ type, id: item.id, label: label ? label.slice(0, 14) : type })
          },
        },
          trackKey !== 'audio' ? h('span', { className: 'dc-clip-handle dc-clip-handle-l', onPointerDown: (e) => beginDrag(e, item, trackKey, 'trimL') }) : null,
          h('span', { className: 'dc-clip-label' }, label),
          trackKey === 'video' && drafted.transitionIn ? h('span', { className: 'dc-clip-fade' }) : null,
          trackKey !== 'audio' ? h('span', { className: 'dc-clip-handle dc-clip-handle-r', onPointerDown: (e) => beginDrag(e, item, trackKey, 'trimR') }) : null)
      }

      const tracks = [
        { key: 'overlays', label: '文字叠层', icon: 'type', items: tl.overlays || [] },
        { key: 'video', label: '主视频轨', icon: 'film', items: videoClips },
        { key: 'subtitles', label: '字幕轨', icon: 'type', items: tl.subtitles || [] },
        { key: 'audio', label: '配音配乐', icon: 'music', items: tl.audioTracks || [] },
      ]
      const selectedClip = selection && selection.type === 'clip' ? tl.clips.find(c => c.id === selection.id) : null

      const toolbar = h('div', { className: 'dc-tl-toolbar' },
        h(IconButton, { icon: 'undo', title: '撤销 (Ctrl+Z)', disabled: !canUndo, onClick: onUndo }),
        h(IconButton, { icon: 'redo', title: '重做 (Ctrl+Shift+Z)', disabled: !canRedo, onClick: onRedo }),
        h('span', { className: 'dc-divider' }),
        h(Button, { size: 'sm', icon: 'scissors', disabled: !selectedClip, title: '在播放头处分割 (S)', onClick: () => onCommit([{ type: 'splitClip', clipId: selectedClip.id, atTime: time }]) }, t('wb.split', '分割')),
        h(Button, { size: 'sm', icon: 'trash', disabled: !selection, title: '删除所选 (Delete)', onClick: () => selection && onCommit([{ type: selection.type === 'subtitle' ? 'removeSubtitle' : selection.type === 'overlay' ? 'removeOverlay' : selection.type === 'audio' ? 'removeAudio' : 'removeClip', ...(selection.type === 'subtitle' ? { subtitleId: selection.id } : selection.type === 'overlay' ? { overlayId: selection.id } : selection.type === 'audio' ? { audioId: selection.id } : { clipId: selection.id }) }]) }, t('wb.delete', '删除')),
        h('span', { className: 'dc-divider' }),
        h(Button, { size: 'sm', icon: 'type', onClick: () => onCommit([{ type: 'addSubtitle', text: '新字幕', start: time, end: time + 3 }]) }, t('wb.addSubtitle', '字幕')),
        h(Button, { size: 'sm', icon: 'sparkles', onClick: () => onCommit([{ type: 'addOverlay', text: '标题文字', start: time, end: time + 4 }]) }, t('wb.addOverlay', '文字动效')),
        audioAssets.length
          ? h('select', {
            className: 'dc-select', style: { width: 150, height: 25, padding: '0 6px', fontSize: 11.5 }, value: '',
            onChange: (e) => { if (e.target.value) onCommit([{ type: 'addAudio', assetId: e.target.value, start: time, kind: 'music', volume: 0.5 }]) },
          }, h('option', { value: '' }, `+ ${t('wb.addAudio', '配乐/音频')}`), audioAssets.map(a => h('option', { key: a.id, value: a.id }, a.name)))
          : null,
        h('span', { className: 'dc-spacer' }),
        h(Button, { size: 'sm', variant: 'ghost', icon: 'layers', onClick: onRebuild }, t('wb.rebuild', '从分镜重建')),
        h('span', { className: 'dc-small dc-muted' }, t('wb.snap', '吸附')),
        h(Switch, { checked: snapOn, onChange: setSnapOn, label: t('wb.snap', '吸附') }),
        h(Icon, { name: 'zoomOut', size: 14 }),
        h('input', { type: 'range', min: 12, max: 120, value: px, className: 'dc-range', title: t('wb.zoom', '缩放'), onChange: e => setPx(Number(e.target.value)) }),
        h(Icon, { name: 'zoomIn', size: 14 }))

      return h('div', { className: 'dc-timeline' },
        toolbar,
        h('div', { className: 'dc-tl-scroll dc-scroll' },
          h('div', { className: 'dc-tl-inner', style: { width: width + 96 } },
            h('div', { className: 'dc-tl-row' },
              h('div', { className: 'dc-tl-label' }),
              h('div', { className: 'dc-tl-ruler', ref: contentRef, style: { width }, onPointerDown: onRulerDown },
                ticks.map(tick => h('span', { key: tick.s, className: cls('dc-tl-tick', tick.major && 'major'), style: { left: tick.s * px } }, tick.major ? `${tick.s}s` : '')),
                h('div', { className: 'dc-tl-playhead', style: { left: time * px } }))),
            tracks.map(track => h('div', { key: track.key, className: 'dc-tl-row' },
              h('div', { className: 'dc-tl-label' }, h(Icon, { name: track.icon, size: 13 }), h('span', null, track.label)),
              h('div', {
                className: cls('dc-tl-lane', `dc-tl-lane-${track.key}`), style: { width },
                onPointerDown: (e) => { seekTo(e.clientX); onSelect(null) },
              },
                track.items.map(item => renderItem(track.key, item)),
                track.key === 'video' && dropX >= 0 ? h('div', { className: 'dc-tl-drop', style: { left: dropX * px } }) : null,
                h('div', { className: 'dc-tl-playhead', style: { left: time * px } })))))),
        !videoClips.length ? h('div', { className: 'dc-tl-empty' }, t('wb.emptyTimeline', '时间线为空：生成分镜视频或从资产库添加片段后即可预览。')) : null)
    }

    function ElementInspector({ data, t, selection, time, onCommit, onSelect, onOpenAsset }) {
      const tl = data.project.timeline
      const assetsById = useMemo(() => Object.fromEntries(data.assets.map(a => [a.id, a])), [data.assets])
      const style = tl.subtitleStyle || {}

      if (!selection) {
        return h('div', { className: 'dc-inspector' },
          h('div', { className: 'dc-inspector-head' }, h(Icon, { name: 'type', size: 14 }), h('span', { className: 'dc-small dc-bold' }, t('wb.subtitleStyle', '字幕样式')),
            h('span', { className: 'dc-tiny dc-muted' }, '透明背景 · 无衬线 · 轻微描边阴影')),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: t('wb.fontSize', '字号') }, h(CommitInput, { value: style.fontSize || 18, type: 'number', min: 10, max: 60, step: 1, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { fontSize: Number(v) } }]) })),
            h(Field, { label: '底部边距' }, h(CommitInput, { value: style.bottomMarginV || 48, type: 'number', min: 0, max: 400, step: 2, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { bottomMarginV: Number(v) } }]) })),
            h(Field, { label: '描边' }, h(CommitInput, { value: style.outline === undefined ? 1.5 : style.outline, type: 'number', min: 0, max: 6, step: 0.5, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { outline: Number(v) } }]) })),
            h(Field, { label: '阴影' }, h(CommitInput, { value: style.shadow === undefined ? 2 : style.shadow, type: 'number', min: 0, max: 8, step: 0.5, onCommit: v => onCommit([{ type: 'setSubtitleStyle', style: { shadow: Number(v) } }]) }))),
          h('div', { className: 'dc-tiny dc-muted' }, t('wb.noSelection', '点击时间线元素可精修，并自动加入 Agent 上下文。')))
      }

      const removeOp = () => {
        if (selection.type === 'subtitle') return { type: 'removeSubtitle', subtitleId: selection.id }
        if (selection.type === 'overlay') return { type: 'removeOverlay', overlayId: selection.id }
        if (selection.type === 'audio') return { type: 'removeAudio', audioId: selection.id }
        return { type: 'removeClip', clipId: selection.id }
      }
      const head = (icon, title, asset) => h('div', { className: 'dc-inspector-head' },
        h(Icon, { name: icon, size: 14 }),
        h('span', { className: 'dc-small dc-bold dc-ellipsis', style: { flex: 1 } }, title),
        asset ? h(IconButton, { icon: 'eye', title: '预览素材', size: 'sm', onClick: () => onOpenAsset(asset) }) : null,
        h(IconButton, { icon: 'x', title: '取消选择 (Esc)', size: 'sm', onClick: () => onSelect(null) }))

      if (selection.type === 'clip') {
        const clip = tl.clips.find(c => c.id === selection.id)
        if (!clip) return null
        const asset = assetsById[clip.assetId] || null
        const videoClips = tl.clips.filter(c => c.trackId === 'video')
        const index = videoClips.findIndex(c => c.id === clip.id)
        return h('div', { className: 'dc-inspector' },
          head('film', clip.label || '片段', asset),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '名称' }, h(CommitInput, { value: clip.label, onCommit: v => onCommit([{ type: 'updateClip', clipId: clip.id, label: v }]) })),
            h(Field, { label: t('wb.duration', '时长（秒）') }, h(CommitInput, { value: clip.duration, type: 'number', min: 0.5, max: 60, step: 0.1, onCommit: v => onCommit([{ type: 'updateClip', clipId: clip.id, duration: Number(v) }]) })),
            h(Field, { label: t('wb.sourceStart', '源起点（秒）') }, h(CommitInput, { value: clip.sourceStart || 0, type: 'number', min: 0, max: 3600, step: 0.1, onCommit: v => onCommit([{ type: 'updateClip', clipId: clip.id, sourceStart: Number(v) }]) })),
            h(Field, { label: t('wb.volume', '音量') }, h('input', { type: 'range', min: 0, max: 2, step: 0.05, className: 'dc-range', value: clip.volume === undefined ? 1 : clip.volume, onChange: e => onCommit([{ type: 'updateClip', clipId: clip.id, volume: Number(e.target.value) }]) })),
            h(Field, { label: t('wb.opacity', '不透明度') }, h('input', { type: 'range', min: 0, max: 1, step: 0.05, className: 'dc-range', value: clip.opacity === undefined ? 1 : clip.opacity, onChange: e => onCommit([{ type: 'updateClip', clipId: clip.id, opacity: Number(e.target.value) }]) })),
            h(Field, { label: t('wb.motion', '画面运动') }, h('select', { className: 'dc-select', value: clip.motion || 'none', onChange: e => onCommit([{ type: 'updateClip', clipId: clip.id, motion: e.target.value }]) },
              h('option', { value: 'none' }, '静止'), h('option', { value: 'ken-burns' }, '缓慢推近')))),
          h('div', { className: 'dc-row dc-wrap' },
            h('span', { className: 'dc-small dc-muted' }, t('wb.transition', '淡入转场')),
            h(Switch, { checked: Boolean(clip.transitionIn), onChange: v => onCommit([{ type: 'updateClip', clipId: clip.id, transitionIn: v }]), label: t('wb.transition', '淡入转场') }),
            h('span', { className: 'dc-small dc-muted' }, '淡出'),
            h(Switch, { checked: Boolean(clip.transitionOut), onChange: v => onCommit([{ type: 'updateClip', clipId: clip.id, transitionOut: v }]), label: '淡出' }),
            h('span', { className: 'dc-small dc-muted' }, t('wb.muted', '静音')),
            h(Switch, { checked: Boolean(clip.muted), onChange: v => onCommit([{ type: 'updateClip', clipId: clip.id, muted: v }]), label: t('wb.muted', '静音') })),
          h('div', { className: 'dc-row dc-wrap' },
            h(Button, { size: 'sm', icon: 'scissors', onClick: () => onCommit([{ type: 'splitClip', clipId: clip.id, atTime: time }]) }, t('wb.split', '分割')),
            h(Button, { size: 'sm', icon: 'arrowLeft', disabled: index <= 0, onClick: () => onCommit([{ type: 'moveClip', clipId: clip.id, index: index - 1 }]) }, '前移'),
            h(Button, { size: 'sm', icon: 'arrowRight', disabled: index < 0 || index >= videoClips.length - 1, onClick: () => onCommit([{ type: 'moveClip', clipId: clip.id, index: index + 1 }]) }, '后移'),
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }

      if (selection.type === 'subtitle') {
        const sub = tl.subtitles.find(s => s.id === selection.id)
        if (!sub) return null
        return h('div', { className: 'dc-inspector' },
          head('type', '字幕'),
          h(Field, { label: t('wb.subtitleText', '字幕文案') }, h(CommitInput, { value: sub.text, onCommit: v => onCommit([{ type: 'updateSubtitle', subtitleId: sub.id, text: v }]), multiline: true, rows: 2 })),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '开始（秒）' }, h(CommitInput, { value: sub.start, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateSubtitle', subtitleId: sub.id, start: Number(v) }]) })),
            h(Field, { label: '结束（秒）' }, h(CommitInput, { value: sub.end, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateSubtitle', subtitleId: sub.id, end: Number(v) }]) }))),
          h('div', { className: 'dc-row' },
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }

      if (selection.type === 'overlay') {
        const overlay = tl.overlays.find(o => o.id === selection.id)
        if (!overlay) return null
        return h('div', { className: 'dc-inspector' },
          head('sparkles', '文字动效'),
          h(Field, { label: t('wb.overlayText', '叠层文字') }, h(CommitInput, { value: overlay.text, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, text: v }]), multiline: true, rows: 2 })),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '开始（秒）' }, h(CommitInput, { value: overlay.start, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, start: Number(v) }]) })),
            h(Field, { label: '结束（秒）' }, h(CommitInput, { value: overlay.end, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, end: Number(v) }]) })),
            h(Field, { label: t('wb.fontSize', '字号') }, h(CommitInput, { value: overlay.fontSize || 30, type: 'number', min: 10, max: 120, step: 1, onCommit: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, fontSize: Number(v) }]) })),
            h(Field, { label: t('wb.color', '颜色') }, h('select', { className: 'dc-select', value: overlay.color || 'white', onChange: e => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, color: e.target.value }]) },
              h('option', { value: 'white' }, '白色'), h('option', { value: '#FFD54A' }, '暖黄'), h('option', { value: '#7DD3FC' }, '天蓝'), h('option', { value: '#FCA5A5' }, '珊瑚红')))),
          h(Field, { label: t('wb.posY', '纵向位置') }, h('input', { type: 'range', min: 0, max: 0.9, step: 0.02, className: 'dc-range', value: overlay.y === undefined ? 0.14 : overlay.y, onChange: e => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, y: Number(e.target.value) }]) })),
          h('div', { className: 'dc-row' },
            h('span', { className: 'dc-small dc-muted' }, '启用'), h(Switch, { checked: overlay.enabled !== false, onChange: v => onCommit([{ type: 'updateOverlay', overlayId: overlay.id, enabled: v }]), label: '启用' }),
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }

      if (selection.type === 'audio') {
        const track = tl.audioTracks.find(a => a.id === selection.id)
        if (!track) return null
        const asset = assetsById[track.assetId] || null
        return h('div', { className: 'dc-inspector' },
          head('music', asset ? asset.name : '音频', asset),
          h('div', { className: 'dc-form-grid' },
            h(Field, { label: '开始（秒）' }, h(CommitInput, { value: track.start, type: 'number', min: 0, step: 0.1, onCommit: v => onCommit([{ type: 'updateAudio', audioId: track.id, start: Number(v) }]) })),
            h(Field, { label: '类型' }, h('select', { className: 'dc-select', value: track.kind || 'music', onChange: e => onCommit([{ type: 'updateAudio', audioId: track.id, kind: e.target.value }]) },
              h('option', { value: 'music' }, '配乐'), h('option', { value: 'voice' }, '配音')))),
          h(Field, { label: t('wb.volume', '音量') }, h('input', { type: 'range', min: 0, max: 2, step: 0.05, className: 'dc-range', value: track.volume === undefined ? 0.8 : track.volume, onChange: e => onCommit([{ type: 'updateAudio', audioId: track.id, volume: Number(e.target.value) }]) })),
          h('div', { className: 'dc-row' },
            h('span', { className: 'dc-spacer' }),
            h(Button, { size: 'sm', variant: 'danger', icon: 'trash', onClick: () => { onCommit([removeOp()]); onSelect(null) } }, t('wb.delete', '删除'))))
      }
      return h('div', { className: 'dc-inspector' },
        h('div', { className: 'dc-inspector-head' }, h(Icon, { name: 'info', size: 14 }), h('span', { className: 'dc-small dc-bold' }, '所选对象不在时间线上')),
        h('div', { className: 'dc-tiny dc-muted' }, '分镜与资产请在「蓝图」「资产库」中编辑；生成镜头视频后会自动出现在时间线。'))
    }

    function WorkbenchView({ data, t, playback, selection, onSelect, onCommit, onAddRef, canUndo, canRedo, onUndo, onRedo, onOpenAsset, initialShowRendered }) {
      const [showRendered, setShowRendered] = useState(Boolean(initialShowRendered))
      const time = useStore(playback, s => s.time)
      const tl = data.project.timeline
      const duration = useMemo(() => Math.max(1, timelineDuration(tl)), [tl])
      const videoClips = useMemo(() => tl.clips.filter(c => c.trackId === 'video').sort((a, b) => a.start - b.start), [tl.clips])

      const liveRef = useRef({})
      liveRef.current = { selection, time, duration, videoClips, tl, showRendered }

      const togglePlay = () => {
        const st = liveRef.current
        if (st.showRendered) return
        if (playback.store.get().playing) playback.store.set({ playing: false })
        else playback.store.set({ time: st.time >= st.duration - 0.05 ? 0 : st.time, playing: true })
      }
      const removeSelected = () => {
        const sel = liveRef.current.selection
        if (!sel) return
        const op = sel.type === 'subtitle' ? { type: 'removeSubtitle', subtitleId: sel.id }
          : sel.type === 'overlay' ? { type: 'removeOverlay', overlayId: sel.id }
            : sel.type === 'audio' ? { type: 'removeAudio', audioId: sel.id }
              : { type: 'removeClip', clipId: sel.id }
        onCommit([op])
        onSelect(null)
      }
      const splitSelected = () => {
        const sel = liveRef.current.selection
        if (!sel || sel.type !== 'clip') return
        onCommit([{ type: 'splitClip', clipId: sel.id, atTime: liveRef.current.time }])
      }

      useEffect(() => {
        const onKey = (e) => {
          const el = e.target
          const tag = el && el.tagName ? el.tagName.toLowerCase() : ''
          if (tag === 'input' || tag === 'textarea' || tag === 'select' || (el && el.isContentEditable)) return
          const st = liveRef.current
          if (e.key === ' ') { e.preventDefault(); togglePlay() }
          else if (e.key === 'Delete' || e.key === 'Backspace') { if (st.selection) { e.preventDefault(); removeSelected() } }
          else if ((e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey) { splitSelected() }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); playback.store.set({ playing: false, time: clamp(st.time - (e.shiftKey ? 1 : 1 / 30), 0, st.duration) }) }
          else if (e.key === 'ArrowRight') { e.preventDefault(); playback.store.set({ playing: false, time: clamp(st.time + (e.shiftKey ? 1 : 1 / 30), 0, st.duration) }) }
          else if (e.key === 'Home') { playback.store.set({ playing: false, time: 0 }) }
          else if (e.key === 'Escape') { onSelect(null) }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [])

      return h('div', { className: 'dc-workbench' },
        h(PreviewMonitor, { data, t, playback, selection, showRendered, onToggleRendered: () => setShowRendered(!showRendered) }),
        h(Timeline, {
          data, t, playback, selection, onSelect, onCommit, onAddRef, canUndo, canRedo, onUndo, onRedo,
          onRebuild: () => onCommit([{ type: 'autoFromShots', overwrite: true }]),
        }),
        h(ElementInspector, { data, t, selection, time, onCommit, onSelect, onOpenAsset }))
    }

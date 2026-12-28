import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { DEFAULT_SUBTITLE_STYLE, resolutionFor } from './constants.js'

export function resolveFfmpegBins(config = {}) {
  const ffmpeg = config.ffmpegPath || process.env.CREATOR_FFMPEG_PATH || process.env.CREATOR_FFMPEG || 'ffmpeg'
  const dir = ffmpeg.includes('/') || ffmpeg.includes('\\') ? path.dirname(ffmpeg) : ''
  const ffprobe = config.ffprobePath || (dir ? path.join(dir, process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe') : 'ffprobe')
  return { ffmpeg, ffprobe }
}

export function toolVersion(bin, args = ['-version']) {
  try {
    const out = execFileSync(bin, args, { encoding: 'utf8', timeout: 8000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    return out.split(/\r?\n/)[0].trim()
  } catch {
    return null
  }
}

export function detectTools(config = {}) {
  const { ffmpeg, ffprobe } = resolveFfmpegBins(config)
  const ffmpegVer = toolVersion(ffmpeg)
  const ffprobeVer = toolVersion(ffprobe)
  return {
    ffmpeg: { ok: Boolean(ffmpegVer), path: ffmpeg, version: ffmpegVer },
    ffprobe: { ok: Boolean(ffprobeVer), path: ffprobe, version: ffprobeVer },
    degraded: !ffmpegVer || !ffprobeVer,
  }
}

export function runProcess(command, args, { signal, cwd, onStderr, onStdoutLine, timeoutMs } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let stderrTail = ''
    let stdoutAll = ''
    let stdoutBuf = ''
    let settled = false
    let timer = null
    if (timeoutMs) {
      timer = setTimeout(() => {
        try { child.kill('SIGKILL') } catch { /* ignore */ }
        reject(new Error(`${path.basename(command)} 超时 (${timeoutMs}ms)`))
      }, timeoutMs)
      if (timer.unref) timer.unref()
    }
    const onAbort = () => {
      try { child.kill('SIGKILL') } catch { /* ignore */ }
    }
    if (signal) {
      if (signal.aborted) onAbort()
      else signal.addEventListener('abort', onAbort, { once: true })
    }
    child.stdout?.on('data', (chunk) => {
      const text = chunk.toString('utf8')
      if (stdoutAll.length < 32 * 1024 * 1024) stdoutAll += text
      if (!onStdoutLine) return
      stdoutBuf += text
      const lines = stdoutBuf.split(/\r?\n/)
      stdoutBuf = lines.pop() || ''
      for (const line of lines) onStdoutLine(line)
    })
    child.stderr?.on('data', (chunk) => {
      const text = chunk.toString('utf8')
      stderrTail = (stderrTail + text).slice(-12000)
      onStderr?.(text)
    })
    child.on('error', (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(err)
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (signal?.aborted) {
        const err = new Error('任务已取消')
        err.name = 'AbortError'
        reject(err)
      } else if (code === 0) {
        resolve({ code, stdout: stdoutAll, stderr: stderrTail })
      } else {
        reject(new Error(`${path.basename(command)} 退出码 ${code}: ${stderrTail.slice(-2000)}`))
      }
    })
  })
}

export async function probeMedia(filePath, config = {}) {
  const { ffprobe } = resolveFfmpegBins(config)
  const res = await runProcess(ffprobe, [
    '-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath,
  ], { timeoutMs: 30000 })
  const info = JSON.parse(res.stdout || '{}')
  const streams = info.streams || []
  const v = streams.find(s => s.codec_type === 'video')
  const a = streams.find(s => s.codec_type === 'audio')
  return {
    durationSec: Number(info.format?.duration || v?.duration || 0) || 0,
    width: v ? Number(v.width) : 0,
    height: v ? Number(v.height) : 0,
    fps: v?.r_frame_rate ? evalRate(v.r_frame_rate) : 0,
    hasVideo: Boolean(v),
    hasAudio: Boolean(a),
    format: info.format?.format_name || '',
    sizeBytes: Number(info.format?.size || 0) || 0,
  }
}

function evalRate(rate) {
  const [n, d] = String(rate).split('/').map(Number)
  return d ? Math.round((n / d) * 100) / 100 : 0
}

export async function extractFrame(videoPath, outPath, timeSec = 0, config = {}) {
  const { ffmpeg } = resolveFfmpegBins(config)
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  await runProcess(ffmpeg, [
    '-y', '-ss', String(Math.max(0, timeSec)), '-i', videoPath,
    '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '3', outPath,
  ], { timeoutMs: 60000 })
  return outPath
}

export function formatSrtTime(sec) {
  const s = Math.max(0, Number(sec) || 0)
  const hh = String(Math.floor(s / 3600)).padStart(2, '0')
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(Math.floor(s % 60)).padStart(2, '0')
  const ms = String(Math.round((s - Math.floor(s)) * 1000)).padStart(3, '0')
  return `${hh}:${mm}:${ss},${ms}`
}

function formatAssTime(sec) {
  const s = Math.max(0, Number(sec) || 0)
  const hh = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(Math.floor(s % 60)).padStart(2, '0')
  const cs = String(Math.floor((s - Math.floor(s)) * 100 + 0.0001)).padStart(2, '0')
  return `${hh}:${mm}:${ss}.${cs}`
}

function cleanSubtitleText(text) {
  return String(text || '').replace(/[\r\n]+/g, ' ').trim()
}

export function buildSrt(subtitles) {
  const sorted = [...(subtitles || [])].filter(s => cleanSubtitleText(s.text)).sort((a, b) => a.start - b.start)
  return sorted.map((s, i) => `${i + 1}\n${formatSrtTime(s.start)} --> ${formatSrtTime(Math.max(s.start + 0.2, s.end))}\n${cleanSubtitleText(s.text)}\n`).join('\n')
}

/**
 * ASS subtitle document following Creator's default subtitle contract:
 * transparent background (BorderStyle=1, never opaque box), clean sans-serif font,
 * light outline & soft shadow, no bubbles / decorative frames / emojis.
 */
export function buildAss(subtitles, style = DEFAULT_SUBTITLE_STYLE, playResX = 1280, playResY = 720) {
  const st = { ...DEFAULT_SUBTITLE_STYLE, ...(style || {}) }
  const fontSizeScaled = Math.round((st.fontSize || 18) * Math.max(playResY, 360) / 720 * 1.5)
  const outline = Number(st.outline ?? 1.5)
  const shadow = Number(st.shadow ?? 2)
  const assFont = String(st.assFontName || 'Microsoft YaHei').replace(/[,{}]/g, '')
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // BorderStyle=1 => outline + drop shadow on a fully transparent background; OutlineColour opaque-ish dark, BackColour transparent shadow.
    `Style: Default,${assFont},${fontSizeScaled},&H00FFFFFF,&H000000FF,&H90000000,&H64000000,0,0,0,0,100,100,0,0,1,${outline},${shadow},${st.align || 2},60,60,${st.bottomMarginV || 48},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ]
  const events = [...(subtitles || [])]
    .filter(s => cleanSubtitleText(s.text))
    .sort((a, b) => a.start - b.start)
    .map(s => {
      const text = cleanSubtitleText(s.text).replace(/\{/g, '(').replace(/\}/g, ')')
      return `Dialogue: 0,${formatAssTime(s.start)},${formatAssTime(Math.max(s.start + 0.2, s.end))},Default,,0,0,0,,${text}`
    })
  return [...header, ...events, ''].join('\n')
}

function escapeDrawText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '’')
    .replace(/:/g, '\\:')
    .replace(/%/g, '\\%')
    .replace(/[\r\n]+/g, ' ')
}

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.avi', '.webm', '.flv', '.m4v'])
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif'])

export function mediaKindOf(filePath) {
  const ext = path.extname(String(filePath)).toLowerCase()
  if (VIDEO_EXTS.has(ext)) return 'video'
  if (IMAGE_EXTS.has(ext)) return 'image'
  if (['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg'].includes(ext)) return 'audio'
  return 'file'
}

/**
 * Render a project timeline into an MP4 with ffmpeg:
 *  1. normalize each visual segment (scale/pad, exact duration, fps, transitions fade, per-clip volume)
 *  2. concatenate segments and overlay text/motion overlays + clean ASS subtitles
 *  3. mix voiceover / music tracks with adelay + amix
 */
export async function renderTimeline(project, timeline, resolveAssetPath, options = {}) {
  const config = options.config || {}
  const tools = detectTools(config)
  if (!tools.ffmpeg.ok || !tools.ffprobe.ok) {
    const err = new Error('缺少 ffmpeg / ffprobe，无法合成成片。请安装 ffmpeg 或在模型配置中设置 ffmpegPath。')
    err.code = 'FFMPEG_MISSING'
    throw err
  }
  const { width, height } = resolutionFor(project.ratio || '16:9', project.resolution || '720p')
  const workDir = options.workDir
  fs.mkdirSync(workDir, { recursive: true })
  const signal = options.signal
  const report = (progress, stage) => options.onProgress?.(Math.max(0, Math.min(100, Math.round(progress))), stage)

  const videoClips = [...(timeline.clips || [])]
    .filter(c => c.trackId === 'video')
    .sort((a, b) => a.start - b.start)
  if (videoClips.length === 0) throw new Error('时间线上还没有视频片段，请先添加分镜视频、素材片段或生成占位镜头')

  // Compute sequential placement along the main video track (overlap-free sequence).
  let cursor = 0
  const segments = videoClips.map((clip) => {
    const dur = Math.max(0.3, Number(clip.duration) || 1)
    const placed = { ...clip, timelineStart: cursor, effectiveDuration: dur }
    cursor += dur
    return placed
  })
  const totalDuration = Math.max(cursor, 1)
  const segDir = path.join(workDir, 'segments')
  fs.mkdirSync(segDir, { recursive: true })
  const segFiles = []

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    const asset = seg.assetId ? resolveAssetPath(seg.assetId) : null
    if (seg.assetId && !asset) throw new Error(`片段引用的资产不存在: ${seg.assetId}`)
    if (asset && !fs.existsSync(asset)) throw new Error(`媒体文件不存在: ${asset}`)
    const out = path.join(segDir, `seg_${String(i).padStart(4, '0')}.mp4`)
    const dur = seg.effectiveDuration
    const kind = asset ? mediaKindOf(asset) : 'none'
    const td = Math.min(Number(seg.transitionDuration ?? (seg.transition ? 0.4 : 0)) || 0, dur / 2)
    const filters = []
    if (kind === 'image') {
      const motion = seg.motion || 'none'
      if (motion === 'ken-burns') {
        filters.push(`scale=${Math.round(width * 1.15)}:${Math.round(height * 1.15)}:force_original_aspect_ratio=increase,crop=${width}:${height}`)
      } else {
        filters.push(`scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`)
      }
    } else {
      filters.push(`scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`)
    }
    filters.push('fps=30', 'format=yuv420p', 'setsar=1')
    if (td > 0 || seg.transitionIn) {
      const fadeIn = td || Math.min(0.4, dur / 3)
      filters.push(`fade=t=in:st=0:d=${fadeIn.toFixed(2)}`)
    }
    if (td > 0 || seg.transitionOut) {
      const fadeOut = td || Math.min(0.4, dur / 3)
      filters.push(`fade=t=out:st=${Math.max(0, dur - fadeOut).toFixed(2)}:d=${fadeOut.toFixed(2)}`)
    }
    const args = ['-y']
    if (kind === 'image') {
      args.push('-loop', '1', '-t', String(dur), '-i', asset)
    } else if (kind === 'video') {
      args.push('-ss', String(Math.max(0, Number(seg.sourceStart) || 0)), '-t', String(dur + 0.5), '-i', asset)
    }
    // Probe source audio presence for real videos.
    let useSourceAudio = false
    if (kind === 'video') {
      try {
        const info = await probeMedia(asset, config)
        useSourceAudio = info.hasAudio && seg.muted !== true
      } catch { useSourceAudio = false }
    }
    args.push('-f', 'lavfi', '-t', String(dur), '-i', 'anullsrc=r=48000:cl=stereo')
    const chain = buildLabelledVideoChain(filters, '[0:v]', '[v]')
    if (useSourceAudio) {
      const vol = Math.max(0, Math.min(4, Number(seg.volume ?? 1)))
      args.push('-filter_complex', `${chain};[0:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${vol}[sa];[sa][1:a]amix=inputs=2:duration=first:normalize=0,apad,atrim=0:${dur}[a]`)
    } else {
      args.push('-filter_complex', `${chain};[1:a]atrim=0:${dur}[a]`)
    }
    args.push('-map', '[v]', '-map', '[a]')
    args.push('-t', String(dur), '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', out)
    report((i / segments.length) * 55, `归一化片段 ${i + 1}/${segments.length}`)
    await runProcess(tools.ffmpeg.path, args, { signal, cwd: workDir, timeoutMs: 10 * 60 * 1000 })
    segFiles.push(out)
  }

  // Concat segments (all share identical codec/timebase/resolution) via re-mux to concat.mp4.
  report(58, '拼接主视频轨')
  const concatFile = path.join(workDir, 'concat.txt')
  fs.writeFileSync(concatFile, segFiles.map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n'), 'utf8')
  const baseVideo = path.join(workDir, 'base.mp4')
  await runProcess(tools.ffmpeg.path, [
    '-y', '-f', 'concat', '-safe', '0', '-i', concatFile,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-ac', '2', baseVideo,
  ], { signal, cwd: workDir, timeoutMs: 5 * 60 * 1000 })

  // Overlay + subtitle + audio mix pass.
  const subtitles = (timeline.subtitles || []).map((s) => {
    if (s.clipRelativeTo) {
      const seg = segments.find(x => x.id === s.clipRelativeTo)
      if (seg) return { ...s, start: seg.timelineStart + (s.relativeStart ?? 0), end: seg.timelineStart + (s.relativeStart ?? 0) + (s.duration ?? (s.end - s.start)) }
    }
    return s
  })
  const assPath = path.join(workDir, 'subtitles.ass')
  fs.writeFileSync(assPath, buildAss(subtitles, timeline.subtitleStyle || project.subtitleStyle, width, height), 'utf8')

  const extraInputs = []
  const overlays = (timeline.overlays || []).filter(o => o.enabled !== false)
  const textOverlays = overlays.filter(o => o.text && o.type !== 'image').slice(0, 40)
  const vFilterParts = []
  let prevLabel = '[0:v]'
  for (let i = 0; i < textOverlays.length; i++) {
    const o = textOverlays[i]
    const start = Math.max(0, Number(o.start) || 0).toFixed(2)
    const end = Math.max(Number(start) + 0.2, Number(o.end) || totalDuration).toFixed(2)
    const nextLabel = `[ov${i}]`
    const fontSize = Math.round(Number(o.fontSize || 30) * height / 720 * 1.4)
    const posX = o.x !== undefined ? Math.round(Number(o.x) * width) : '(w-text_w)/2'
    const posY = o.y !== undefined ? Math.round(Number(o.y) * height) : Math.round(height * 0.16)
    vFilterParts.push(`${prevLabel}drawtext=text='${escapeDrawText(o.text)}':fontcolor=${o.color || 'white'}:fontsize=${fontSize}:borderw=2:bordercolor=black@0.65:box=0:shadowcolor=black@0.5:shadowx=2:shadowy=2:x=${posX}:y=${posY}:enable='between(t,${start},${end})'${nextLabel}`)
    prevLabel = nextLabel
  }
  vFilterParts.push(`${prevLabel}ass=subtitles.ass[vout]`)

  const audioInputs = []
  const musicTracks = (timeline.audioTracks || []).filter(a => a.assetId)
  for (const at of musicTracks) {
    const p = resolveAssetPath(at.assetId)
    if (!p || !fs.existsSync(p)) continue
    const idx = 1 + audioInputs.length
    extraInputs.push('-i', p)
    audioInputs.push({ idx, at })
  }
  const mixParts = ['[0:a]volume=1[a0]']
  const mixLabels = ['[a0]']
  for (const { idx, at } of audioInputs) {
    const delayMs = Math.round(Math.max(0, Number(at.start) || 0) * 1000)
    const vol = Math.max(0, Math.min(4, Number(at.volume ?? 0.8)))
    const lbl = `[a${idx}]`
    mixParts.push(`[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=${delayMs}:all=1,volume=${vol},apad,atrim=0:${totalDuration.toFixed(2)}${lbl}`)
    mixLabels.push(lbl)
  }
  if (mixLabels.length > 1) {
    mixParts.push(`${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:normalize=0[aout]`)
  } else {
    mixParts.push('[a0]anull[aout]')
  }

  const filterScriptPath = path.join(workDir, 'filter.txt')
  fs.writeFileSync(filterScriptPath, [...vFilterParts, ...mixParts].join(';\n'), 'utf8')
  const outFile = options.outFile || path.join(workDir, 'final.mp4')
  const finalArgs = [
    '-y', '-i', baseVideo, ...extraInputs,
    '-filter_complex_script', filterScriptPath,
    '-map', '[vout]', '-map', '[aout]',
    '-t', String(totalDuration.toFixed(2)),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outFile,
  ]
  let lastReported = 60
  await runProcess(tools.ffmpeg.path, finalArgs, {
    signal,
    cwd: workDir,
    timeoutMs: 20 * 60 * 1000,
    onStderr: (chunk) => {
      const matches = [...chunk.matchAll(/time=(\d+):(\d+):([\d.]+)/g)]
      if (matches.length) {
        const m = matches[matches.length - 1]
        const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
        const pct = 62 + Math.min(36, (sec / totalDuration) * 36)
        if (pct - lastReported >= 2) {
          lastReported = pct
          report(pct, '合成画面、字幕与音频')
        }
      }
    },
  })
  report(100, '成片合成完成')
  return { filePath: outFile, durationSec: totalDuration, width, height }
}

function buildLabelledVideoChain(filters, inLabel, outLabel) {
  // Prefix first filter with input label and last filter with output label.
  const clean = [...filters]
  return `${inLabel}${clean.join(',')}${outLabel}`
}

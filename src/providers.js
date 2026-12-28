import fs from 'node:fs'
import path from 'node:path'
import { resolveSecret } from './llm.js'
import { imageFileToDataUrl } from './llm.js'

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms)
  if (signal) {
    if (signal.aborted) { clearTimeout(t); const e = new Error('任务已取消'); e.name = 'AbortError'; reject(e); return }
    signal.addEventListener('abort', () => { clearTimeout(t); const e = new Error('任务已取消'); e.name = 'AbortError'; reject(e) }, { once: true })
  }
})

async function fetchJson(url, { method = 'GET', headers = {}, body, signal, timeoutMs = 120000 } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const res = await fetch(url, { method, headers, body, signal: controller.signal })
    const text = await res.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { /* non-json */ }
    if (!res.ok) {
      const detail = json?.message || json?.error?.message || text.slice(0, 500)
      const err = new Error(`供应商请求失败 HTTP ${res.status} (${url}): ${detail}`)
      err.status = res.status
      throw err
    }
    return json
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

export async function downloadToFile(url, outPath, { signal, headers = {}, timeoutMs = 180000 } = {}) {
  if (url.startsWith('data:')) {
    const comma = url.indexOf(',')
    const meta = url.slice(0, comma)
    const b64 = url.slice(comma + 1)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, Buffer.from(b64, meta.includes('base64') ? 'base64' : 'utf8'))
    return outPath
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const res = await fetch(url, { headers, signal: controller.signal, redirect: 'follow' })
    if (!res.ok) throw new Error(`下载媒体失败 HTTP ${res.status}: ${url.slice(0, 160)}`)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    const tmp = `${outPath}.part`
    const buf = Buffer.from(await res.arrayBuffer())
    fs.writeFileSync(tmp, buf)
    fs.renameSync(tmp, outPath)
    return outPath
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

function dashScopeBase(profile) {
  const raw = (profile.baseUrl || 'https://dashscope.aliyuncs.com').replace(/\/+$/, '')
  if (raw.includes('/compatible-mode/v1')) return raw.replace('/compatible-mode/v1', '')
  return raw
}

function joinEndpoint(baseUrl, suffix) {
  const clean = (baseUrl || '').replace(/\/+$/, '')
  if (clean.endsWith(suffix)) return clean
  return `${clean}${suffix}`
}

function sizeStringForImage(ratio = '16:9', resolution = '720p') {
  const table = {
    '16:9': { '480p': '832*480', '720p': '1280*720', '1080p': '1920*1080' },
    '9:16': { '480p': '480*832', '720p': '720*1280', '1080p': '1080*1920' },
    '1:1': { '480p': '640*640', '720p': '1024*1024', '1080p': '1440*1440' },
    '4:3': { '480p': '640*480', '720p': '960*720', '1080p': '1440*1080' },
    '3:4': { '480p': '480*640', '720p': '720*960', '1080p': '1080*1440' },
  }
  return (table[ratio] || table['16:9'])[resolution] || '1280*720'
}

export async function generateImage(profile, settings, params, { signal, outDir, onProgress } = {}) {
  const protocol = profile.protocol || 'openai-compatible'
  const model = profile.model || 'gpt-image-1'
  const { prompt, ratio = '16:9', resolution = '720p', referencePaths = [] } = params
  fs.mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, `image_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.png`)
  onProgress?.(10, '提交图片生成任务')

  if (protocol === 'dashscope') {
    const base = dashScopeBase(profile)
    const apiKey = resolveSecret(settings, profile)
    if (!apiKey) throw new Error('缺少 DashScope API Key：请设置 DASHSCOPE_API_KEY 环境变量或模型配置的 apiKeyEnv')
    const headers = { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }
    if (/^qwen-image/i.test(model)) {
      onProgress?.(30, 'DashScope Qwen-Image 同步生成中')
      const content = [...referencePaths.map(p => ({ image: imageFileToDataUrl(p) })), { text: prompt }]
      const json = await fetchJson(`${base}/api/v1/services/aigc/multimodal-generation/generation`, {
        method: 'POST', headers, signal,
        body: JSON.stringify({ model, input: { messages: [{ role: 'user', content }] }, parameters: { size: sizeStringForImage(ratio, resolution).replace('*', '*'), watermark: false } }),
      })
      const parts = json.output?.choices?.[0]?.message?.content || []
      const imgUrl = parts.find(x => x.image)?.image
      if (!imgUrl) throw new Error(`DashScope 图片返回为空: ${JSON.stringify(json).slice(0, 400)}`)
      await downloadToFile(imgUrl, outPath, { signal })
      return outPath
    }
    const created = await fetchJson(`${base}/api/v1/services/aigc/text2image/image-synthesis`, {
      method: 'POST',
      headers: { ...headers, 'x-dashscope-async': 'enable' },
      signal,
      body: JSON.stringify({
        model,
        input: { prompt, ...(referencePaths.length ? { ref_images: referencePaths.slice(0, 4).map(imageFileToDataUrl) } : {}) },
        parameters: { size: sizeStringForImage(ratio, resolution), n: 1, watermark: false },
      }),
    })
    const taskId = created.output?.task_id || created.task_id
    if (!taskId) throw new Error(`DashScope 未返回 task_id: ${JSON.stringify(created).slice(0, 300)}`)
    onProgress?.(20, `图片任务排队中 (${taskId})`)
    for (let i = 0; i < 180; i++) {
      await sleep(i === 0 ? 2000 : 4000, signal)
      const st = await fetchJson(`${base}/api/v1/tasks/${taskId}`, { headers, signal })
      const status = st.output?.task_status
      onProgress?.(Math.min(95, 20 + i * 2), `图片生成中 (${status})`)
      if (status === 'SUCCEEDED') {
        const url = st.output?.results?.find(r => r.url)?.url || st.output?.results?.[0]?.url || st.output?.url
        if (!url) throw new Error('图片任务成功但未找到结果 URL')
        await downloadToFile(url, outPath, { signal })
        return outPath
      }
      if (status === 'FAILED' || status === 'CANCELED') {
        throw new Error(`图片生成失败: ${st.output?.message || st.output?.code || '未知原因'}`)
      }
    }
    throw new Error('图片生成超时')
  }

  if (protocol === 'gemini') {
    const apiKey = resolveSecret(settings, profile)
    if (!apiKey) throw new Error('缺少 Gemini API Key：请设置 GEMINI_API_KEY')
    const base = (profile.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '')
    const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const parts = [
      { text: prompt },
      ...referencePaths.slice(0, 14).map((p) => {
        const ext = path.extname(p).toLowerCase()
        return { inlineData: { mimeType: ext === '.png' ? 'image/png' : 'image/jpeg', data: fs.readFileSync(p).toString('base64') } }
      }),
    ]
    const json = await fetchJson(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['IMAGE'] } }),
    })
    const imgPart = (json.candidates?.[0]?.content?.parts || []).find(p => p.inlineData?.data)
    if (!imgPart) throw new Error('Gemini 图片生成未返回图像数据')
    fs.writeFileSync(outPath, Buffer.from(imgPart.inlineData.data, 'base64'))
    return outPath
  }

  // OpenAI compatible (OpenAI, Ark Seedream, custom gateways).
  const base = (profile.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const apiKey = resolveSecret(settings, profile)
  const headers = { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) }
  const sizePx = ratio === '9:16' ? (resolution === '1080p' ? '1088x1920' : '720x1280') : ratio === '1:1' ? '1024x1024' : (resolution === '1080p' ? '1920x1080' : '1280x720')
  const body = { model, prompt, n: 1, size: sizePx }
  let json
  try {
    json = await fetchJson(joinEndpoint(base, '/images/generations'), { method: 'POST', headers, body: JSON.stringify(body), signal })
  } catch (err) {
    // Ark / Seedream specific parameter fallback
    if (protocol === 'volcengine' || protocol === 'ark') {
      json = await fetchJson(joinEndpoint(base, '/images/generations'), {
        method: 'POST', headers, signal,
        body: JSON.stringify({ model, prompt, size: ratio === '9:16' ? '2K' : '2K', response_format: 'url', ...(referencePaths.length ? { image: referencePaths.map(imageFileToDataUrl) } : {}) }),
      })
    } else throw err
  }
  const item = json.data?.[0] || json.output?.results?.[0] || json
  if (item.b64_json) {
    fs.writeFileSync(outPath, Buffer.from(item.b64_json, 'base64'))
  } else if (item.url) {
    await downloadToFile(item.url, outPath, { signal })
  } else {
    throw new Error(`图片接口返回为空: ${JSON.stringify(json).slice(0, 400)}`)
  }
  onProgress?.(95, '保存图片资产')
  return outPath
}

function dashVideoSize(resolution = '720p', ratio = '16:9') {
  const map = {
    '16:9': { '480p': '832*480', '720p': '1280*720', '1080p': '1920*1080' },
    '9:16': { '480p': '480*832', '720p': '720*1280', '1080p': '1080*1920' },
    '1:1': { '480p': '640*640', '720p': '960*960', '1080p': '1440*1440' },
    '4:3': { '480p': '640*480', '720p': '960*720', '1080p': '1440*1080' },
    '3:4': { '480p': '480*640', '720p': '720*960', '1080p': '1080*1440' },
  }
  return (map[ratio] || map['16:9'])[String(resolution).toLowerCase()] || '1280*720'
}

export async function generateVideo(profile, settings, params, { signal, outDir, onProgress } = {}) {
  const protocol = profile.protocol || 'dashscope'
  const model = profile.model || 'wan2.7'
  const { prompt, mode = 't2v', durationSec = 5, resolution = '720p', ratio = '16:9', referencePaths = [] } = params
  fs.mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, `video_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp4`)
  onProgress?.(5, `提交视频生成任务 (${mode})`)

  if (protocol === 'dashscope') {
    const base = dashScopeBase(profile)
    const apiKey = resolveSecret(settings, profile)
    if (!apiKey) throw new Error('缺少 DashScope API Key：请设置 DASHSCOPE_API_KEY 或模型配置的 apiKeyEnv')
    const headers = { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }
    const input = { prompt }
    if (referencePaths.length) {
      if (mode === 'i2v') input.img_url = imageFileToDataUrl(referencePaths[0])
      else {
        input.reference_urls = referencePaths.map(imageFileToDataUrl)
        input.ref_url = input.reference_urls[0]
      }
    }
    const created = await fetchJson(`${base}/api/v1/services/aigc/video-generation/video-synthesis`, {
      method: 'POST',
      headers: { ...headers, 'x-dashscope-async': 'enable' },
      signal,
      body: JSON.stringify({
        model,
        input,
        parameters: {
          size: dashVideoSize(resolution, ratio),
          duration: durationSec,
          prompt_extend: true,
        },
      }),
    })
    const taskId = created.output?.task_id || created.task_id
    if (!taskId) throw new Error(`视频任务创建失败: ${JSON.stringify(created).slice(0, 400)}`)
    return pollDashTask(base, taskId, headers, outPath, { signal, onProgress, label: '视频生成' })
  }

  if (protocol === 'volcengine' || protocol === 'ark') {
    const base = (profile.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '')
    const apiKey = resolveSecret(settings, profile)
    if (!apiKey) throw new Error('缺少火山引擎 ARK_API_KEY')
    const headers = { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }
    const content = [{ type: 'text', text: `${prompt} --ratio ${ratio} --dur ${durationSec} --res ${resolution}` }]
    referencePaths.forEach((p, i) => {
      const role = mode === 'r2v' ? 'reference_image' : (i === 0 ? 'first_frame' : 'last_frame')
      content.push({ type: 'image_url', image_url: { url: imageFileToDataUrl(p) }, role })
    })
    const created = await fetchJson(`${base}/contents/generations/tasks`, {
      method: 'POST', headers, signal, body: JSON.stringify({ model, content }),
    })
    const taskId = created.id
    if (!taskId) throw new Error(`Seedance 任务创建失败: ${JSON.stringify(created).slice(0, 300)}`)
    for (let i = 0; i < 240; i++) {
      await sleep(i === 0 ? 3000 : 5000, signal)
      const st = await fetchJson(`${base}/contents/generations/tasks/${taskId}`, { headers, signal })
      onProgress?.(Math.min(95, 10 + i * 1.2), `Seedance ${st.status}`)
      if (st.status === 'succeeded') {
        const url = st.content?.video_url || st.content?.[0]?.video_url
        if (!url) throw new Error('Seedance 任务成功但缺少 video_url')
        await downloadToFile(url, outPath, { signal })
        return outPath
      }
      if (st.status === 'failed' || st.status === 'cancelled') {
        throw new Error(`Seedance 生成失败: ${st.error?.message || JSON.stringify(st).slice(0, 300)}`)
      }
    }
    throw new Error('Seedance 视频生成超时')
  }

  if (protocol === 'minimax') {
    const base = (profile.baseUrl || 'https://api.minimaxi.com').replace(/\/+$/, '')
    const apiKey = resolveSecret(settings, profile)
    if (!apiKey) throw new Error('缺少 MINIMAX_API_KEY')
    const headers = { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }
    const created = await fetchJson(`${base}/v1/video_generation`, {
      method: 'POST', headers, signal,
      body: JSON.stringify({
        model,
        prompt,
        duration: durationSec,
        resolution: resolution === '1080p' ? '1080P' : '768P',
        ...(referencePaths[0] && mode !== 't2v' ? { first_frame_image: imageFileToDataUrl(referencePaths[0]) } : {}),
      }),
    })
    const taskId = created.task_id
    if (!taskId) throw new Error(`MiniMax 任务创建失败: ${JSON.stringify(created).slice(0, 300)}`)
    for (let i = 0; i < 240; i++) {
      await sleep(i === 0 ? 3000 : 5000, signal)
      const st = await fetchJson(`${base}/v1/query/video_generation?task_id=${taskId}`, { headers, signal })
      onProgress?.(Math.min(95, 10 + i * 1.2), `MiniMax ${st.status}`)
      if (st.status === 'Success') {
        const f = await fetchJson(`${base}/v1/files/retrieve?file_id=${st.file_id}`, { headers, signal })
        const url = f.file?.download_url
        if (!url) throw new Error('MiniMax 未返回下载地址')
        await downloadToFile(url, outPath, { signal })
        return outPath
      }
      if (st.status === 'Fail' || st.status === 'Failed') throw new Error(`MiniMax 生成失败: ${JSON.stringify(st).slice(0, 300)}`)
    }
    throw new Error('MiniMax 视频生成超时')
  }

  // OpenAI Sora / OpenAI-compatible /videos async contract.
  const base = (profile.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const apiKey = resolveSecret(settings, profile)
  const headers = { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) }
  const size = ratio === '9:16' ? '720x1280' : '1280x720'
  const created = await fetchJson(joinEndpoint(base, '/videos'), {
    method: 'POST', headers, signal,
    body: JSON.stringify({ model, prompt, size, seconds: String(durationSec) }),
  })
  if (!created.id) throw new Error(`视频接口未返回任务 id: ${JSON.stringify(created).slice(0, 300)}`)
  for (let i = 0; i < 240; i++) {
    await sleep(i === 0 ? 3000 : 5000, signal)
    const st = await fetchJson(`${base}/videos/${created.id}`, { headers, signal })
    onProgress?.(Math.min(95, 10 + i * 1.2), `视频任务 ${st.status}`)
    if (st.status === 'completed' || st.status === 'succeeded') {
      const directUrl = st.video_url || st.url || st.content?.video_url
      if (directUrl) await downloadToFile(directUrl, outPath, { signal })
      else await downloadToFile(`${base}/videos/${created.id}/content`, outPath, { signal, headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {} })
      return outPath
    }
    if (st.status === 'failed' || st.status === 'error') throw new Error(`视频生成失败: ${st.error?.message || '未知错误'}`)
  }
  throw new Error('视频生成超时')
}

async function pollDashTask(base, taskId, headers, outPath, { signal, onProgress, label }) {
  for (let i = 0; i < 240; i++) {
    await sleep(i === 0 ? 3000 : 5000, signal)
    const st = await fetchJson(`${base}/api/v1/tasks/${taskId}`, { headers, signal })
    const status = st.output?.task_status
    onProgress?.(Math.min(95, 10 + i * 1.1), `${label}中 (${status || 'PENDING'})`)
    if (status === 'SUCCEEDED') {
      const url = st.output?.video_url || st.output?.results?.find(r => r.url)?.url || st.output?.results?.[0]?.url
      if (!url) throw new Error(`${label}成功但未找到视频 URL`)
      await downloadToFile(url, outPath, { signal })
      return outPath
    }
    if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
      throw new Error(`${label}失败: ${st.output?.message || st.output?.code || status}`)
    }
  }
  throw new Error(`${label}超时`)
}

export async function synthesizeTts(profile, settings, { text, voice, speed }, { signal, outDir } = {}) {
  const protocol = profile.protocol || 'openai-compatible'
  const model = profile.model || 'tts-1'
  fs.mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, `tts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`)

  if (protocol === 'dashscope' && !model.includes('cosyvoice')) {
    const base = dashScopeBase(profile)
    const apiKey = resolveSecret(settings, profile)
    if (!apiKey) throw new Error('缺少 DashScope API Key')
    const json = await fetchJson(`${base}/api/v1/services/aigc/multimodal-generation/generation`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        input: { text, voice: voice || 'Cherry', language_type: 'Auto' },
      }),
    })
    const audio = json.output?.audio
    if (audio?.data) {
      fs.writeFileSync(outPath, Buffer.from(audio.data, 'base64'))
      return outPath
    }
    const url = audio?.url || json.output?.choices?.[0]?.message?.audio?.url
    if (!url) throw new Error(`TTS 未返回音频: ${JSON.stringify(json).slice(0, 300)}`)
    await downloadToFile(url, outPath, { signal })
    return outPath
  }

  const base = (profile.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const apiKey = resolveSecret(settings, profile)
  const res = await fetch(joinEndpoint(base, '/audio/speech'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
    body: JSON.stringify({ model, voice: voice || 'alloy', input: text, response_format: 'mp3', ...(speed ? { speed } : {}) }),
    signal,
  })
  if (!res.ok) throw new Error(`TTS 失败 HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`)
  fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()))
  return outPath
}

export async function transcribeAudio(profile, settings, filePath, { signal } = {}) {
  const protocol = profile.protocol || 'openai-compatible'
  const model = profile.model || 'whisper-1'
  if (protocol === 'dashscope') {
    const base = dashScopeBase(profile)
    const apiKey = resolveSecret(settings, profile)
    if (!apiKey) throw new Error('缺少 DashScope API Key')
    const mime = filePath.endsWith('.wav') ? 'audio/wav' : filePath.endsWith('.mp3') ? 'audio/mpeg' : 'audio/mp4'
    const dataUri = `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`
    const json = await fetchJson(`${base}/api/v1/services/aigc/multimodal-generation/generation`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        input: { messages: [{ role: 'user', content: [{ audio: dataUri }] }] },
      }),
    })
    const msg = json.output?.choices?.[0]?.message
    const text = Array.isArray(msg?.content) ? msg.content.map(c => c.text || '').join('') : (msg?.text || '')
    return { text: text || '', segments: [], raw: json }
  }
  const base = (profile.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const apiKey = resolveSecret(settings, profile)
  const form = new FormData()
  const buf = fs.readFileSync(filePath)
  form.append('file', new Blob([buf]), path.basename(filePath))
  form.append('model', model)
  form.append('response_format', 'verbose_json')
  const res = await fetch(joinEndpoint(base, '/audio/transcriptions'), {
    method: 'POST',
    headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {},
    body: form,
    signal,
  })
  if (!res.ok) throw new Error(`ASR 失败 HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const json = await res.json()
  return {
    text: json.text || '',
    segments: (json.segments || []).map(s => ({ start: s.start, end: s.end, text: s.text })),
    raw: json,
  }
}

export async function webGrounding(settings, query, { signal } = {}) {
  const provider = settings.groundingProvider || ''
  const apiKey = process.env[settings.groundingApiKeyEnv || ''] || process.env.SERPER_API_KEY || process.env.TAVILY_API_KEY || ''
  if (!provider || !apiKey) return []
  if (provider === 'serper') {
    const json = await fetchJson('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({ q: query, num: 5 }),
      signal,
    })
    return (json.organic || []).slice(0, 5).map(r => ({ title: r.title, snippet: r.snippet, link: r.link }))
  }
  if (provider === 'tavily') {
    const json = await fetchJson('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, query, max_results: 5 }),
      signal,
    })
    return (json.results || []).map(r => ({ title: r.title, snippet: r.content, link: r.url }))
  }
  return []
}

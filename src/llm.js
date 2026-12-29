import fs from 'node:fs'
import path from 'node:path'

export function resolveSecret(settings, profile = {}) {
  const envName = profile.apiKeyEnv || settings.llmApiKeyEnv || ''
  if (envName && process.env[envName]) return process.env[envName]
  if (profile.protocol === 'dashscope') {
    return process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY || ''
  }
  if (profile.protocol === 'volcengine' || profile.protocol === 'ark') {
    return process.env.ARK_API_KEY || process.env.VOLCENGINE_API_KEY || ''
  }
  if (profile.protocol === 'gemini') return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || ''
  if (profile.protocol === 'minimax') return process.env.MINIMAX_API_KEY || ''
  if (profile.protocol === 'openai' || profile.protocol === 'openai-compatible') {
    return process.env.OPENAI_API_KEY || process.env.OPENAI_KEY || ''
  }
  return ''
}

export function findProfile(settings, kind, preferredId = '') {
  const profiles = Array.isArray(settings.profiles) ? settings.profiles : []
  const preferredMap = {
    llm: settings.llmProfileId,
    vlm: settings.vlmProfileId,
    image: settings.imageProfileId,
    video: settings.videoProfileId,
    asr: settings.asrProfileId,
    tts: settings.ttsProfileId,
  }
  const wanted = preferredId || preferredMap[kind]
  if (wanted) {
    const found = profiles.find(p => p.id === wanted && (p.kind === kind || (kind === 'vlm' && p.kind === 'llm') || (kind === 'llm' && p.kind === 'vlm')))
    if (found) return found
  }
  if (kind === 'vlm') return profiles.find(p => p.kind === 'vlm') || profiles.find(p => p.kind === 'llm' && (p.vision || /vl|vision|4o|gemini|claude/i.test(p.model))) || null
  return profiles.find(p => p.kind === kind) || null
}

export function estimateTokensOfContent(content) {
  if (typeof content === 'string') return Math.ceil(content.length / 3.5)
  if (!Array.isArray(content)) return 0
  let total = 0
  for (const b of content) {
    if (b.type === 'text') total += Math.ceil(String(b.text || '').length / 3.5)
    else if (b.type === 'image') total += 1100
    else total += Math.ceil(JSON.stringify(b).length / 4)
  }
  return total
}

/**
 * Context-budget guard: reserve reply headroom min(4096, 5% of window), then
 * degrade inline media observation blocks (clamped by mediaClampRatio) before
 * compressing older conversation turns. URL-referenced media is not counted.
 */
export function applyContextBudget(messages, settings = {}, systemTokens = 0) {
  const windowTokens = Number(settings.contextWindowTokens) || 131072
  const reserve = Math.min(4096, Math.floor(windowTokens * 0.05))
  const budget = Math.max(4096, windowTokens - reserve)
  const degradeEnabled = settings.mediaObservationDegradeEnabled !== false
  const clampRatio = Number(settings.mediaClampRatio) > 0 ? Number(settings.mediaClampRatio) : 0.5

  let list = messages.map(m => ({ ...m, content: Array.isArray(m.content) ? [...m.content] : m.content }))
  const countMedia = (arr) => arr.reduce((sum, m) => sum + (Array.isArray(m.content) ? m.content.filter(b => b.type === 'image' || b.type === 'image_url').length : 0), 0)
  const measure = (arr) => systemTokens + arr.reduce((sum, m) => sum + estimateTokensOfContent(m.content) + 6, 0)

  let degraded = 0
  if (degradeEnabled) {
    const maxInlineTokens = Math.floor(budget * Math.min(1, clampRatio))
    for (let i = 0; i < list.length; i++) {
      if (!Array.isArray(list[i].content)) continue
      let mediaTokens = list[i].content.reduce((s, b) => s + (b.type === 'image' || b.type === 'image_url' ? 1100 : 0), 0)
      if (mediaTokens > maxInlineTokens) {
        list[i].content = list[i].content.filter((b) => {
          if ((b.type === 'image' || b.type === 'image_url') && mediaTokens > maxInlineTokens) {
            mediaTokens -= 1100
            degraded += 1
            return false
          }
          return true
        })
        list[i].content.push({ type: 'text', text: '[部分内联媒体已因上下文预算降级省略；可重新读取原文件]' })
      }
    }
    if (measure(list) > budget) {
      for (let i = 0; i < list.length && measure(list) > budget; i++) {
        if (!Array.isArray(list[i].content)) continue
        const next = list[i].content.filter((b) => {
          if ((b.type === 'image' || b.type === 'image_url')) { degraded += 1; return false }
          return true
        })
        if (next.length !== list[i].content.length) {
          next.push({ type: 'text', text: '[媒体观察已降级为文本引用以适配上下文窗口]' })
          list[i] = { ...list[i], content: next }
        }
      }
    }
  }
  // Compress older history (preserve first user goal and trailing turns).
  while (list.length > 4 && measure(list) > budget) {
    const dropIdx = list[0].role === 'user' ? 1 : 0
    list.splice(dropIdx, 1)
    degraded += 1
  }
  if (measure(list) > budget) {
    for (const m of list) {
      if (typeof m.content === 'string' && m.content.length > 12000) m.content = m.content.slice(0, 12000) + '\n…[历史过长已截断]'
      else if (Array.isArray(m.content)) {
        for (const b of m.content) if (b.type === 'text' && b.text.length > 12000) b.text = b.text.slice(0, 12000) + '\n…[历史过长已截断]'
      }
    }
  }
  return { messages: list, degraded, budget, estimatedTokens: measure(list), mediaDropped: countMedia(messages) - countMedia(list) }
}

export function extractJson(text) {
  if (!text) return null
  let s = String(text).trim()
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) s = fence[1].trim()
  try { return JSON.parse(s) } catch { /* try balanced scan */ }
  const start = s.search(/[{[]/)
  if (start < 0) return null
  const open = s[start]
  const close = open === '{' ? '}' : ']'
  let depth = 0
  let inStr = false
  let escape = false
  for (let i = start; i < s.length; i++) {
    const ch = s[i]
    if (escape) { escape = false; continue }
    if (ch === '\\') { escape = true; continue }
    if (ch === '"') { inStr = !inStr; continue }
    if (inStr) continue
    if (ch === open) depth += 1
    else if (ch === close) {
      depth -= 1
      if (depth === 0) {
        const candidate = s.slice(start, i + 1)
        try { return JSON.parse(candidate) } catch { return null }
      }
    }
  }
  return null
}

export async function fileToImageAttachment(ctx, filePath, mediaTypeOverride) {
  const ext = path.extname(filePath).toLowerCase()
  const mediaType = mediaTypeOverride || (ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg')
  if (ctx?.attachments) {
    const data = fs.readFileSync(filePath)
    const ref = await ctx.attachments.saveImage({ data: new Uint8Array(data), mediaType, name: path.basename(filePath) })
    return { type: 'image', attachment: ref }
  }
  return null
}

export function imageFileToDataUrl(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg'
  const b64 = fs.readFileSync(filePath).toString('base64')
  return `data:${mime};base64,${b64}`
}

function toOpenAiContent(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const b of content) {
    if (b.type === 'text') parts.push({ type: 'text', text: String(b.text || '') })
    else if (b.type === 'image_url') parts.push(b)
    else if (b.type === 'image' && b.dataUrl) parts.push({ type: 'image_url', image_url: { url: b.dataUrl } })
  }
  if (parts.every(p => p.type === 'text')) return parts.map(p => p.text).join('\n')
  return parts
}

function toOpenAiMessages(messages) {
  const out = []
  for (const m of messages) {
    if (m.role === 'tool') {
      out.push({
        role: 'tool',
        tool_call_id: m.toolCallId,
        content: typeof m.content === 'string' ? m.content : (m.content || []).map(b => b.text || '').join(''),
      })
    } else if (m.role === 'assistant' && m.toolCalls?.length) {
      out.push({
        role: 'assistant',
        content: typeof m.content === 'string' ? m.content : toOpenAiContent(m.content),
        tool_calls: m.toolCalls.map(tc => ({ id: tc.id, type: 'function', function: { name: tc.name, arguments: tc.arguments || '{}' } })),
      })
    } else {
      out.push({ role: m.role, content: toOpenAiContent(m.content) })
    }
  }
  return out
}

export async function completeChat(ctx, settings, options = {}) {
  const profile = options.profile || findProfile(settings, 'llm')
  const useHttp = Boolean(profile && profile.baseUrl && profile.protocol !== 'dsh-llm') || Boolean(settings.llmBaseUrl)
  const system = options.system || ''

  if (useHttp) {
    const baseUrl = (profile?.baseUrl || settings.llmBaseUrl).replace(/\/+$/, '')
    const model = options.model || profile?.model || settings.llmModel
    const apiKey = profile ? resolveSecret(settings, profile) : (process.env[settings.llmApiKeyEnv || 'OPENAI_API_KEY'] || process.env.OPENAI_API_KEY || '')
    const url = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`
    const body = {
      model,
      messages: system ? [{ role: 'system', content: system }, ...toOpenAiMessages(options.messages || [])] : toOpenAiMessages(options.messages || []),
      temperature: options.temperature ?? 0.7,
      ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
      ...(options.tools?.length ? { tools: options.tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) } : {}),
      ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify(body),
      signal: options.signal,
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`LLM 请求失败 HTTP ${res.status}: ${text.slice(0, 600)}`)
    const json = JSON.parse(text)
    const msg = json.choices?.[0]?.message || {}
    const toolCalls = (msg.tool_calls || []).map(tc => ({ id: tc.id, name: tc.function?.name, arguments: tc.function?.arguments || '{}' }))
    if (typeof options.onDelta === 'function' && typeof msg.content === 'string' && msg.content) options.onDelta(msg.content)
    return {
      text: typeof msg.content === 'string' ? msg.content : '',
      toolCalls,
      blocks: [{ type: 'text', text: msg.content || '' }, ...toolCalls.map(tc => ({ type: 'tool-call', id: tc.id, name: tc.name, arguments: tc.arguments }))],
      finishReason: toolCalls.length ? 'tool-calls' : 'stop',
      provider: baseUrl,
      model,
      rawContent: msg.content || '',
    }
  }

  // DSH native llm route.
  const llm = ctx?.llm || (ctx?.get ? ctx.get('llm') : undefined)
  if (!llm) throw new Error('当前配置未提供可用 LLM：请在插件模型配置中设置 OpenAI 兼容 LLM，或在 DSH 中启用模型服务。')
  let provider = options.provider || settings.llmProvider
  let model = options.model || settings.llmModel
  if ((!provider || !model) && ctx?.agentDefaultModel) {
    const sel = ctx.agentDefaultModel.currentSelection()
    provider = provider || sel.provider
    model = model || sel.model
  }
  if (!provider || !model) throw new Error('未解析到默认模型路由，请在模型配置中选择 LLM 提供商与模型。')

  const reqMessages = (options.messages || []).map((m) => {
    if (m.role === 'tool') {
      return {
        id: m.id || `msg_${Math.random().toString(36).slice(2, 10)}`,
        role: 'tool',
        toolCallId: m.toolCallId,
        content: [{ type: 'text', text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }],
        source: { kind: 'tool', callId: m.toolCallId },
        ...(m.isError ? { isError: true } : {}),
      }
    }
    if (m.role === 'assistant') {
      const content = []
      if (m.content) {
        for (const b of (Array.isArray(m.content) ? m.content : [{ type: 'text', text: m.content }])) {
          if (b.type === 'text' && b.text) content.push({ type: 'text', text: b.text })
          else if (b.type === 'tool-call') content.push(b)
        }
      }
      for (const tc of (m.toolCalls || [])) {
        if (!content.some(c => c.type === 'tool-call' && c.id === tc.id)) {
          content.push({ type: 'tool-call', id: tc.id, name: tc.name, arguments: tc.arguments || '{}' })
        }
      }
      return {
        id: m.id || `msg_${Math.random().toString(36).slice(2, 10)}`,
        role: 'assistant',
        content: content.length ? content : [{ type: 'text', text: ' ' }],
        source: { kind: 'model', provider, model },
      }
    }
    const content = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content
    return m.id && m.source ? m : { role: 'user', content }
  })

  const streamOptions = {
    provider,
    model,
    messages: reqMessages,
    ...(system ? { system } : {}),
    temperature: options.temperature ?? 0.7,
    ...(options.maxTokens ? { maxTokens: options.maxTokens } : {}),
    ...(options.tools?.length ? { tools: options.tools.map(t => ({ name: t.name, description: t.description, parameters: t.parameters })) } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  }

  let text = ''
  const blocks = []
  let finish = { kind: 'stop' }
  const seenEnd = new Set()
  for await (const chunk of llm.stream(streamOptions)) {
    if (chunk.type === 'text-delta') {
      text += chunk.text || ''
      if (typeof options.onDelta === 'function' && chunk.text) options.onDelta(chunk.text)
    }
    else if (chunk.type === 'block-end' && chunk.block) {
      seenEnd.add(chunk.index)
      if (chunk.block.type === 'text') text = text.length ? text : (text + (chunk.block.text || ''))
      blocks.push(chunk.block)
    } else if (chunk.type === 'finish') finish = chunk.reason || { kind: 'stop' }
  }
  if (finish.kind === 'error') throw new Error(finish.failure?.message || 'LLM 调用失败')
  if (blocks.length === 0) {
    if (text) blocks.push({ type: 'text', text })
  } else if (text && !blocks.some(b => b.type === 'text')) {
    blocks.unshift({ type: 'text', text })
  }
  const toolCalls = blocks.filter(b => b.type === 'tool-call').map(b => ({ id: b.id, name: b.name, arguments: typeof b.arguments === 'string' ? b.arguments : JSON.stringify(b.arguments || {}) }))
  const finalText = text || blocks.filter(b => b.type === 'text').map(b => b.text).join('\n')
  return { text: finalText, toolCalls, blocks, finishReason: finish.kind || 'stop', provider, model }
}

export async function completeVlm(ctx, settings, { prompt, imagePaths = [], system, signal, jsonMode = false }) {
  const profile = findProfile(settings, 'vlm') || findProfile(settings, 'llm')
  const messages = [{
    role: 'user',
    content: [
      { type: 'text', text: prompt },
      ...imagePaths.map(p => ({ type: 'image', dataUrl: imageFileToDataUrl(p), localPath: p })),
    ],
  }]
  if (profile && profile.baseUrl && profile.protocol !== 'dsh-llm') {
    return completeChat(ctx, settings, { profile, system: system || '你是视频创作平台的视觉理解专家（VLM）。', messages, temperature: 0.2, signal, jsonMode })
  }
  // Use DSH native route with attachment blocks when supported.
  const llm = ctx?.llm || ctx?.get?.('llm')
  let provider = settings.llmProvider
  let model = settings.llmModel
  if ((!provider || !model) && ctx?.agentDefaultModel) {
    const sel = ctx.agentDefaultModel.currentSelection()
    provider = provider || sel.provider
    model = model || sel.model
  }
  if (llm && provider && model) {
    try {
      const content = [{ type: 'text', text: prompt }]
      for (const p of imagePaths) {
        const block = await fileToImageAttachment(ctx, p)
        if (block) content.push(block)
      }
      let text = ''
      for await (const chunk of llm.stream({ provider, model, system: system || '你是视频创作平台的视觉理解专家（VLM），请客观描述画面主体、构图、光线、动作与文字。', messages: [{ role: 'user', content }], temperature: 0.2, signal })) {
        if (chunk.type === 'text-delta') text += chunk.text || ''
        else if (chunk.type === 'finish' && chunk.reason?.kind === 'error') throw new Error(chunk.reason.failure?.message || 'VLM 失败')
      }
      if (text) return { text }
    } catch (err) {
      if (!profile?.baseUrl) throw err
    }
  }
  if (profile?.baseUrl) return completeChat(ctx, settings, { profile, system, messages, temperature: 0.2, signal })
  throw new Error('未配置可用视觉模型：请添加 VLM 模型配置或在 DSH 模型服务中启用支持图片输入的模型。')
}

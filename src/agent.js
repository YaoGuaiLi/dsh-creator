import { applyContextBudget, completeChat } from './llm.js'
import { buildToolDefs } from './tools.js'

const DIRECTOR_SYSTEM = `你是 Creator 视频创作总导演兼编剧与视觉开发（Creator Lead Agent），运行在 DeepSeek Harness 原生视频创作插件中。
你的职责：围绕用户的创作目标与当前选中的项目对象（分镜、资产、时间线片段、字幕、时间点区间）进行策划、编剧、分镜拆分、素材理解与高光剪辑、媒体生产调度与精修建议。
协作铁律：
1. 先读取上下文：每次任务先参考下方给出的「当前项目状态」与「关联上下文」；需要最新信息时使用 creator_project / creator_storyboard / creator_asset / creator_timeline 工具查询。
2. 剧本阶段门禁：新短剧默认「先写剧本，确认后再生成图片/视频」。你不能替用户确认剧本。遇到 SCRIPT_CONFIRMATION_REQUIRED 或 needsScriptConfirmation 时，明确请用户在工作台顶部点击「确认剧本并允许制作」，不要反复尝试媒体生成。
3. 付费生产确认：图片/视频生成工具返回 confirmationRequired 时，生产确认卡已经出现在工作台 Agent 面板上方。用一两句话总结对象、模型和预计费用（CNY），请用户点击「继续」或「取消」，切勿重复提交相同生成请求。
4. 权威操作归属：确认剧本、审阅托盘「保留/撤销」、生产确认「继续/取消」都属于用户操作，只能引导和解释，不尝试调用不存在的确认工具。
5. 精确操作：用户指定「只改第 2 段字幕」「把 3.2s 到 8s 的片段调短」时，只调用 creator_timeline apply 针对对应 clipId / subtitleId 做最小修改，不要清空或重建整个时间线。
6. 字幕与提示词风格：普通字幕使用简洁短句，不添加气泡、底板、边框或 emoji；R2V 参考图引用顺序固定为 storyboard → lineup → character → scene → prop。
7. 上下文经济：工具结果会给出有界摘要；已有项目状态足够时不必重复全量拉取。回复保持简洁中文（用户用英文则用英文），列出已完成的动作与下一步建议。`

export function resolveContextRefs(service, projectId, contextRefs = []) {
  const p = service.store.getProject(projectId)
  const lines = []
  const seen = new Set()
  for (const ref of contextRefs.slice(0, 30)) {
    if (!ref) continue
    const key = JSON.stringify(ref)
    if (seen.has(key)) continue
    seen.add(key)
    const type = ref.type || ref.kind || 'asset'
    if (type === 'range' || ref.start !== undefined && ref.end !== undefined && !ref.id) {
      lines.push(`- 时间区间：${Number(ref.start).toFixed(2)}s – ${Number(ref.end).toFixed(2)}s（总时长内局部区间，聚焦该段修改）`)
      continue
    }
    if (type === 'time') {
      lines.push(`- 时间点：${Number(ref.time || ref.start || 0).toFixed(2)}s`)
      continue
    }
    const id = ref.id || ref.targetId
    if (type === 'text' || ref.text) {
      lines.push(`- 用户划选的文本片段：「${String(ref.text || '').slice(0, 600)}」`)
      continue
    }
    if (type === 'shot' || (ref.shotIndex !== undefined)) {
      const sh = p.storyboard.find(s => s.id === id) || p.storyboard[(ref.shotIndex || 1) - 1]
      if (sh) lines.push(`- 镜头 #${sh.index} (shotId=${sh.id}, title="${sh.title}", ${sh.durationSec}s, ${sh.shotType}): 画面说明=${sh.description}；字幕=${sh.subtitle || sh.dialogue || '无'}；imageAssetId=${sh.imageAssetId || '无'}；videoAssetId=${sh.videoAssetId || '无'}`)
    } else if (type === 'clip' || type === 'element') {
      const c = p.timeline.clips.find(x => x.id === id)
      if (c) lines.push(`- 时间线片段 (clipId=${c.id}, label="${c.label}", track=${c.trackId}, 时间线 ${c.start}s 起长 ${c.duration}s, 源内偏移 ${c.sourceStart}s, 音量 ${c.volume}, 转场=${c.transitionIn ? '有' : '无'})`)
    } else if (type === 'subtitle') {
      const s = p.timeline.subtitles.find(x => x.id === id)
      if (s) lines.push(`- 字幕 (subtitleId=${s.id}, ${s.start}s-${s.end}s): "${s.text}"`)
    } else if (type === 'overlay') {
      const o = p.timeline.overlays.find(x => x.id === id)
      if (o) lines.push(`- 动效/文字叠层 (overlayId=${o.id}, ${o.start}s-${o.end}s): "${o.text}"`)
    } else if (type === 'script') {
      lines.push(`- 剧本梗概：${p.script.logline || ''}；简介：${(p.script.synopsis || '').slice(0, 400)}`)
    } else if (id) {
      const a = service.store.state.assets[id]
      if (a) lines.push(`- 资产 (assetId=${a.id}, name="${a.name}", kind=${a.kind}, ${a.durationSec ? a.durationSec.toFixed(1) + 's' : ''}): ${a.analysis?.summary || a.prompt || ''}`)
    }
  }
  if (refRangeOnly(contextRefs) && !lines.some(l => l.includes('时间区间'))) {
    // handled above
  }
  return lines.join('\n')
}

function refRangeOnly(refs) { return refs.some(r => r && (r.type === 'range' || r.type === 'time')) }

function projectBrief(service, p) {
  const summary = service.projectSummary(p)
  const chars = p.script.characters.map(c => `${c.name}(${c.id}${c.anchorAssetId ? ',有锚点图' : ''})`).join('、') || '无'
  const scenes = p.script.scenes.map(s => `${s.name}(${s.id})`).join('、') || '无'
  const shotsBrief = p.storyboard.slice(0, 30).map(s => `  #${s.index} id=${s.id} [${s.shotType}/${s.durationSec}s] ${s.title}${s.videoAssetId ? '[已出片]' : s.imageAssetId ? '[已出图]' : '[未出图]'} 字幕:"${(s.subtitle || '').slice(0, 30)}"`).join('\n')
  const tl = service.getTimeline({ projectId: p.id })
  const recentClips = p.timeline.clips.slice(0, 30).map(c => `  ${c.id}: ${c.label} (${c.trackId}, start=${c.start}s, dur=${c.duration}s)`).join('\n')
  const subs = p.timeline.subtitles.slice(0, 30).map(s => `  ${s.id}: [${s.start.toFixed(1)}-${s.end.toFixed(1)}s] ${s.text}`).join('\n')
  return [
    `项目：「${p.title}」 id=${p.id} 类型=${p.kind} 画幅=${p.ratio} 分辨率=${p.resolution} 风格=${p.style}`,
    `目标：${p.goal || '（未填写）'}`,
    `剧本确认状态：${summary.scriptConfirmed ? `已确认 (版本 v${p.confirmedScriptVersion})，允许媒体制作` : (p.requireScriptConfirmation ? `未确认 (当前 v${p.scriptVersion})，媒体生成被锁定` : '无需确认（已开放全流程）')}`,
    `梗概：${p.script.logline || p.script.synopsis || '（未写）'}`,
    `角色：${chars}`,
    `场景：${scenes}`,
    p.storyboard.length ? `分镜 (${p.storyboard.length} 个)：\n${shotsBrief}` : '分镜：尚未拆分',
    `时间线（总长 ${tl.durationSec.toFixed(1)}s，片段 ${p.timeline.clips.length} 个，字幕 ${p.timeline.subtitles.length} 条，叠层 ${p.timeline.overlays.length} 个）：\n${recentClips || '  (空)'}`,
    subs ? `部分字幕：\n${subs}` : '',
    `待审阅项：${summary.pendingReviews} 个`,
  ].filter(Boolean).join('\n').slice(0, 16000)
}

export async function runAgentChat(service, { projectId, message, contextRefs = [], provider, model }, exec = {}) {
  if (!message || !String(message).trim()) throw new Error('消息不能为空')
  service.store.getProject(projectId)
  const settings = service.settings

  // Live run state consumed by the AgentDock activity feed while the job runs.
  const live = { running: true, steps: [], text: '', startedAt: Date.now() }
  service.chatLive.set(projectId, live)

  // Coalesce external abort signal with project-level stop button.
  const controller = new AbortController()
  service.chatAborts.set(projectId, controller)
  const onOuterAbort = () => controller.abort()
  exec.signal?.addEventListener('abort', onOuterAbort, { once: true })

  const previousChat = service.store.chatHistory(projectId)
    .filter(m => m.role === 'user' || m.role === 'assistant')
    .slice(-16)
    .map(m => ({ role: m.role, content: String(m.content || m.text || '') }))

  const userContent = `[用户指令]\n${message}\n\n[当前项目状态]\n${projectBrief(service, service.store.getProject(projectId))}` +
    (contextRefs.length ? `\n\n[关联上下文（选中的片段/资产/时间区间等）]\n${resolveContextRefs(service, projectId, contextRefs)}` : '')

  service.store.appendChat(projectId, [{ role: 'user', content: String(message), refs: contextRefs, at: Date.now() }])

  const tools = buildToolDefs(service)
  const toolSchemas = tools.map(t => ({ name: t.name, description: t.description, parameters: t.parameters }))
  const messages = [...previousChat, { role: 'user', content: userContent }]
  let finalText = ''
  let rounds = 0
  const toolLog = []

  try {
    for (; rounds < 10; rounds++) {
      live.text = ''
      const budgeted = applyContextBudget(messages, settings)
      const res = await completeChat(service.ctx, settings, {
        profile: undefined,
        provider,
        model,
        system: DIRECTOR_SYSTEM,
        messages: budgeted.messages,
        tools: toolSchemas,
        temperature: 0.6,
        maxTokens: 4096,
        signal: controller.signal,
        onDelta: (delta) => { live.text += delta },
      })

      if (res.toolCalls?.length) {
        messages.push({
          role: 'assistant',
          content: res.text || '',
          blocks: res.blocks,
          toolCalls: res.toolCalls,
        })
        for (const tc of res.toolCalls) {
          let parsed = {}
          try { parsed = tc.arguments ? JSON.parse(tc.arguments) : {} } catch { parsed = {} }
          // Scope all tool calls to the current project for safety.
          parsed = { ...parsed, projectId }
          const tool = tools.find(t => t.name === tc.name)
          let outputObj
          try {
            if (!tool) outputObj = { ok: false, error: `未知工具 ${tc.name}` }
            else outputObj = await tool.execute(parsed, { signal: controller.signal })
          } catch (err) {
            outputObj = { ok: false, error: err?.message || String(err) }
          }
          toolLog.push({ name: tc.name, args: summarizeArgs(parsed), ok: outputObj?.ok !== false })
          live.steps.push({ name: tc.name, ok: outputObj?.ok !== false, at: Date.now(), args: summarizeArgs(parsed) })
          service.store.notify(projectId, 'tool-step')
          messages.push({
            role: 'tool',
            toolCallId: tc.id,
            content: [{ type: 'text', text: JSON.stringify(outputObj).slice(0, 18000) }],
            isError: outputObj?.ok === false,
          })
        }
        continue
      }

      finalText = res.text || '已完成处理（模型未输出额外说明）。'
      break
    }

    if (!finalText) finalText = '本轮已执行多步工具操作；请查看工作台更新，如需继续可随时告诉我下一步。'
    service.store.appendChat(projectId, [{ role: 'assistant', content: finalText, toolLog, rounds: rounds + 1, at: Date.now() }])
    return { ok: true, reply: finalText, toolLog, rounds: rounds + 1 }
  } catch (err) {
    const aborted = controller.signal.aborted || err?.name === 'AbortError'
    const text = aborted ? '已停止本次 Agent 执行。' : `执行遇到问题：${err?.message || String(err)}`
    service.store.appendChat(projectId, [{ role: 'assistant', content: text, error: !aborted, at: Date.now() }])
    return { ok: false, reply: text, error: err?.message || String(err), aborted }
  } finally {
    live.running = false
    service.chatAborts.delete(projectId)
    exec.signal?.removeEventListener('abort', onOuterAbort)
  }
}

function summarizeArgs(a) {
  const out = {}
  for (const [k, v] of Object.entries(a || {})) {
    if (k === 'projectId' || k === 'manifest') continue
    if (typeof v === 'string') out[k] = v.slice(0, 120)
    else out[k] = v
  }
  return out
}

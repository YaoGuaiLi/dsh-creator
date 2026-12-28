export const PACKAGE_NAME = 'dsh-creator'
export const API_ROOT = '/dsh-creator'
export const SCHEMA_VERSION = 1

export const R2V_REFERENCE_ORDER = ['storyboard', 'lineup', 'character', 'scene', 'prop']

export const DEFAULT_SUBTITLE_STYLE = {
  fontFamily: 'Microsoft YaHei, PingFang SC, Arial, sans-serif',
  assFontName: 'Microsoft YaHei',
  fontSize: 18,
  color: '#FFFFFF',
  background: 'transparent',
  borderStyle: 'clean-outline',
  outline: 1.5,
  shadow: 2,
  bottomMarginV: 48,
  align: 2,
}

export const RATIO_DIMENSIONS = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '1:1': { width: 960, height: 960 },
  '4:3': { width: 960, height: 720 },
  '3:4': { width: 720, height: 960 },
}

export const RESOLUTION_SCALES = {
  '480p': 0.67,
  '720p': 1,
  '1080p': 1.5,
}

export function resolutionFor(ratio = '16:9', quality = '720p') {
  const base = RATIO_DIMENSIONS[ratio] || RATIO_DIMENSIONS['16:9']
  const scale = RESOLUTION_SCALES[quality] || 1
  return {
    width: Math.round((base.width * scale) / 2) * 2,
    height: Math.round((base.height * scale) / 2) * 2,
  }
}

/**
 * Capability contracts per (protocol family + exact or prefix model id).
 * Both the settings UI, preflight validation and agent prompts read this table.
 */
export const VIDEO_CAPABILITY_RULES = [
  {
    match: /^(wan3\.0-video|wan3\.0-video-prime)(-|$)/i,
    label: 'DashScope Wan3 All-in-One',
    protocols: ['dashscope'],
    modes: ['t2v', 'i2v', 'r2v'],
    durations: [2, 3, 4, 5, 6, 7, 8, 9, 10],
    resolutions: ['480p', '720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    maxRefImages: 7,
  },
  {
    match: /^(wan2\.[2-9]|happyhorse-1\.1)/i,
    label: 'DashScope Wan2.x / HappyHorse',
    protocols: ['dashscope'],
    modes: ['t2v', 'i2v', 'r2v'],
    durations: [5, 10],
    resolutions: ['480p', '720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    maxRefImages: 4,
  },
  {
    match: /^doubao-seedance-2-5/i,
    label: 'Volcengine Seedance 2.5',
    protocols: ['volcengine', 'ark'],
    modes: ['t2v', 'i2v', 'r2v'],
    durations: [4, 5, 6, 8, 10, 12, 15, 20, 30],
    minDuration: 4,
    maxDuration: 30,
    resolutions: ['480p', '720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    maxRefImages: 30,
  },
  {
    match: /^doubao-seedance/i,
    label: 'Volcengine Seedance',
    protocols: ['volcengine', 'ark'],
    modes: ['t2v', 'i2v', 'r2v'],
    durations: [4, 5, 6, 8, 10, 12, 15],
    resolutions: ['480p', '720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    maxRefImages: 9,
  },
  {
    match: /^veo-3/i,
    label: 'Google Veo 3.x',
    protocols: ['gemini'],
    modes: ['t2v', 'i2v'],
    durations: [4, 6, 8],
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16'],
    maxRefImages: 3,
  },
  {
    match: /^(MiniMax-Hailuo|MiniMax-Hailuo-2\.3)/i,
    label: 'MiniMax Hailuo',
    protocols: ['minimax'],
    modes: ['t2v', 'i2v'],
    durations: [6, 10],
    resolutions: ['768p', '1080p'],
    ratios: ['16:9', '9:16'],
    maxRefImages: 1,
  },
  {
    match: /^(MiniMax-H3|S2V)/i,
    label: 'MiniMax H3 / S2V',
    protocols: ['minimax'],
    modes: ['t2v', 'i2v', 'r2v'],
    durations: [4, 5, 6, 8, 10, 12, 15],
    minDuration: 4,
    maxDuration: 15,
    resolutions: ['480p', '768p', '2k'],
    ratios: ['16:9', '9:16', '1:1'],
    maxRefImages: 9,
  },
  {
    match: /kling.*(2\.6|v2-6)/i,
    label: 'Kling 2.6',
    protocols: ['dashscope', 'kling'],
    modes: ['t2v', 'i2v'],
    durations: [5, 10],
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1'],
    maxRefImages: 2,
  },
  {
    match: /kling.*(3|v3|omni)/i,
    label: 'Kling 3 / Omni',
    protocols: ['dashscope', 'kling'],
    modes: ['t2v', 'i2v', 'r2v'],
    durations: [3, 5, 8, 10, 15],
    minDuration: 3,
    maxDuration: 15,
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1'],
    maxRefImages: 7,
  },
  {
    match: /viduq3-turbo/i,
    label: 'Vidu Q3 Turbo',
    protocols: ['dashscope', 'vidu'],
    modes: ['t2v', 'i2v', 'r2v'],
    durations: [4, 5, 8, 10],
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1'],
    maxRefImages: 7,
  },
  {
    match: /viduq3(-mix)?$/i,
    label: 'Vidu Q3 (reference only)',
    protocols: ['dashscope', 'vidu'],
    modes: ['r2v'],
    durations: [4, 5, 8, 10],
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16', '1:1'],
    maxRefImages: 7,
  },
  {
    match: /viduq2-pro/i,
    label: 'Vidu Q2 Pro',
    protocols: ['dashscope', 'vidu'],
    modes: ['i2v', 'r2v'],
    durations: [4, 5, 8, 10],
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16'],
    maxRefImages: 7,
  },
  {
    match: /viduq2/i,
    label: 'Vidu Q2',
    protocols: ['dashscope', 'vidu'],
    modes: ['t2v', 'r2v'],
    durations: [4, 5, 8, 10],
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16'],
    maxRefImages: 7,
  },
  {
    match: /sora/i,
    label: 'OpenAI Sora',
    protocols: ['openai', 'openai-compatible'],
    modes: ['t2v', 'i2v'],
    durations: [4, 5, 8, 10, 12],
    resolutions: ['720p', '1080p'],
    ratios: ['16:9', '9:16'],
    maxRefImages: 1,
  },
]

export function findVideoCapability(model, protocol = 'openai-compatible') {
  const rule = VIDEO_CAPABILITY_RULES.find(r => r.match.test(String(model || '')))
  if (!rule) {
    return {
      label: model || 'Custom video model',
      protocols: [protocol],
      modes: ['t2v', 'i2v', 'r2v'],
      durations: null,
      minDuration: 1,
      maxDuration: 30,
      resolutions: null,
      ratios: null,
      maxRefImages: 8,
      custom: true,
    }
  }
  return { ...rule, custom: false }
}

export function validateVideoRequest({ model, protocol = 'dashscope', mode = 't2v', durationSec = 5, resolution = '720p', ratio = '16:9', refCount = 0 }) {
  const cap = findVideoCapability(model, protocol)
  if (protocol && cap.protocols && !cap.protocols.includes(protocol)) {
    // Allow cross-protocol hosting (DashScope hosts Kling/Vidu, OpenAI-compatible gateways host many).
    if (!['openai-compatible', 'custom', 'dashscope'].includes(protocol)) {
      return { ok: false, code: 'MODEL_PROTOCOL_UNSUPPORTED', error: `模型 ${model} 不支持协议 ${protocol}（支持：${cap.protocols.join('、')}）` }
    }
  }
  if (!cap.modes.includes(mode)) {
    return { ok: false, code: 'VIDEO_MODE_UNSUPPORTED', error: `模型 ${model} 不支持模式 ${mode}（支持：${cap.modes.join('/')}）` }
  }
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return { ok: false, code: 'VIDEO_DURATION_INVALID', error: '视频时长必须为正数' }
  }
  if (cap.minDuration && durationSec < cap.minDuration) {
    return { ok: false, code: 'VIDEO_DURATION_UNSUPPORTED', error: `模型 ${model} 最短时长为 ${cap.minDuration}s，当前 ${durationSec}s` }
  }
  if (cap.maxDuration && durationSec > cap.maxDuration) {
    return { ok: false, code: 'VIDEO_DURATION_UNSUPPORTED', error: `模型 ${model} 最长时长为 ${cap.maxDuration}s，当前 ${durationSec}s` }
  }
  if (cap.durations && !cap.durations.includes(durationSec)) {
    return { ok: false, code: 'VIDEO_DURATION_UNSUPPORTED', error: `模型 ${model} 不支持时长 ${durationSec}s（支持：${cap.durations.join('/')}s）` }
  }
  if (cap.resolutions && resolution && !cap.resolutions.includes(String(resolution).toLowerCase())) {
    return { ok: false, code: 'VIDEO_RESOLUTION_UNSUPPORTED', error: `模型 ${model} 不支持分辨率 ${resolution}（支持：${cap.resolutions.join('/')}）` }
  }
  if (cap.ratios && ratio && !cap.ratios.includes(ratio)) {
    return { ok: false, code: 'VIDEO_RATIO_UNSUPPORTED', error: `模型 ${model} 不支持画幅 ${ratio}（支持：${cap.ratios.join('/')}）` }
  }
  if (mode === 'i2v' && refCount < 1) {
    return { ok: false, code: 'I2V_NEEDS_REFERENCE', error: '图生视频（i2v）至少需要一张参考图' }
  }
  if (mode === 'r2v' && refCount < 1) {
    return { ok: false, code: 'R2V_NEEDS_REFERENCE', error: '参考生视频（r2v）至少需要一张参考素材' }
  }
  if (refCount > (cap.maxRefImages || 8)) {
    return { ok: false, code: 'TOO_MANY_REFERENCES', error: `模型 ${model} 最多支持 ${cap.maxRefImages} 张参考图，当前 ${refCount} 张` }
  }
  return { ok: true, capability: cap }
}

/** Reference catalog prices used ONLY for local pre-submit estimates. */
export const PRICE_TABLE = {
  'qwen-image': { unit: 'image', cny: 0.25 },
  'wanx': { unit: 'image', cny: 0.2 },
  'z-image': { unit: 'image', cny: 0.1 },
  'gpt-image': { unit: 'image', cny: 0.3 },
  'seedream': { unit: 'image', cny: 0.25 },
  'flux': { unit: 'image', cny: 0.35 },
  'wan3.0-video': { unit: 'second', cny: 0.7 },
  'wan2.7': { unit: 'second', cny: 0.6 },
  'wan2.': { unit: 'second', cny: 0.6 },
  'kling': { unit: 'second', cny: 0.8 },
  'vidu': { unit: 'second', cny: 0.5 },
  'seedance': { unit: 'second', cny: 0.6 },
  'veo': { unit: 'second', cny: 2.5 },
  'sora': { unit: 'second', cny: 1.0 },
  'MiniMax': { unit: 'second', cny: 0.6 },
}

export function lookupUnitPrice(model = '', kind = 'image') {
  const key = Object.keys(PRICE_TABLE).find(k => model.toLowerCase().includes(k.toLowerCase()))
  if (key) return PRICE_TABLE[key].cny
  return kind === 'video' ? 0.6 : kind === 'tts' ? 0.05 : kind === 'image' ? 0.2 : 0
}

export const DEFAULT_SUBTITLE_TEMPLATE_NOTE = '透明背景、清晰无衬线字体、轻微描边与阴影；不自动添加气泡、底板、边框或表情。'

export const BUILTIN_TEMPLATES = [
  {
    id: 'cat-launch',
    name: '非正式发布会',
    description: '多参考图一致性、全屏双语大字与快节奏 R2V 发布会式短片（支持上传音频作配乐）',
    kind: 'general',
    ratio: '16:9',
    resolution: '720p',
    durationTargetSec: 30,
    style: 'clean keynote launch, bold full-screen bilingual kinetic typography, confident pacing',
    scriptSeed: '一场「非正式发布会」：像发布重磅新品一样发布一只猫/一个主角。开场悬念钩子，中段三个卖点（性格、绝活、名场面），结尾 slogan 收束。',
    motionPreset: 'bold-launch',
    bilingualCaptions: true,
  },
  {
    id: 'short-drama-cinematic',
    name: '电影感短剧',
    description: '强冲突开场、情绪反转、温暖结局；先剧本后制作，角色锚点保证跨镜一致性',
    kind: 'short_drama',
    ratio: '9:16',
    resolution: '720p',
    durationTargetSec: 45,
    style: 'cinematic short drama, dramatic lighting, shallow depth of field, strong emotional beats',
    scriptSeed: '快节奏、强冲突、结局温暖的竖屏短剧，前三秒抛出核心矛盾，中段升级误会，结尾反转治愈。',
  },
  {
    id: 'product-showcase',
    name: '产品种草展示',
    description: '痛点引入 → 核心卖点 → 使用场景 → 行动号召，适合电商与品牌短片',
    kind: 'general',
    ratio: '9:16',
    resolution: '1080p',
    durationTargetSec: 30,
    style: 'commercial product showcase, clean studio lighting, crisp macro details',
    scriptSeed: '为产品做一条 30 秒高转化展示短片：前 3 秒痛点钩子，中间 3 个核心卖点特写，结尾品牌口号。',
  },
  {
    id: 'vlog-highlight',
    name: 'Vlog / 素材高光混剪',
    description: '理解现有素材、ASR 识别人声并挑选精彩时刻，自动编排节奏与简洁字幕',
    kind: 'edit',
    ratio: '16:9',
    resolution: '1080p',
    durationTargetSec: 60,
    style: 'energetic vlog highlight reel, rhythmic cuts, clean sans-serif subtitles',
    scriptSeed: '从现有素材中剪出高光时刻，保留有信息量的原声片段，配上干净的解说字幕。',
  },
  {
    id: 'edu-math-tutorial',
    name: '知识图解微课',
    description: '概念拆解、分步讲解、清晰字幕与旁白配音（继承原 Creator 教学技能思路）',
    kind: 'general',
    ratio: '16:9',
    resolution: '1080p',
    durationTargetSec: 60,
    style: 'clean educational explainer, flat vector diagrams, calm narration, clear step-by-step visuals',
    scriptSeed: '把一个抽象知识点拆成「直觉引入 → 核心概念 → 一个例子 → 常见误区 → 一句话总结」五步。',
  },
]

export const DEFAULT_SETTINGS = {
  llmProvider: '',
  llmModel: '',
  llmBaseUrl: '',
  llmApiKeyEnv: '',
  vlmProfileId: '',
  imageProfileId: '',
  videoProfileId: '',
  asrProfileId: '',
  ttsProfileId: '',
  groundingProvider: '',
  groundingApiKeyEnv: '',
  requireProductionConfirmation: true,
  currency: 'CNY',
  contextWindowTokens: 131072,
  mediaObservationDegradeEnabled: true,
  mediaClampRatio: 0.5,
  continuationSummaryEnabled: true,
  ffmpegPath: '',
  profiles: [],
}

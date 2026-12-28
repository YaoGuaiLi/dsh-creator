import { lookupUnitPrice } from './constants.js'

export function estimateImageCost(settings, count = 1, modelOverride) {
  const profiles = settings.profiles || []
  const prof = profiles.find(p => p.kind === 'image' && (!settings.imageProfileId || p.id === settings.imageProfileId)) || profiles.find(p => p.kind === 'image')
  const model = modelOverride || prof?.model || 'image-default'
  const unitPrice = Number(prof?.unitPriceCny) >= 0 ? Number(prof.unitPriceCny) : lookupUnitPrice(model, 'image')
  return {
    model,
    kind: 'image',
    quantity: count,
    unit: '张',
    unitPriceCny: Math.round(unitPrice * 10000) / 10000,
    totalCny: Math.round(unitPrice * count * 10000) / 10000,
    currency: settings.currency || 'CNY',
  }
}

export function estimateVideoCost(settings, durationSec = 5, modelOverride) {
  const profiles = settings.profiles || []
  const prof = profiles.find(p => p.kind === 'video' && (!settings.videoProfileId || p.id === settings.videoProfileId)) || profiles.find(p => p.kind === 'video')
  const model = modelOverride || prof?.model || 'video-default'
  const unitPrice = Number(prof?.unitPriceCny) >= 0 ? Number(prof.unitPriceCny) : lookupUnitPrice(model, 'video')
  return {
    model,
    kind: 'video',
    quantity: durationSec,
    unit: '秒',
    unitPriceCny: Math.round(unitPrice * 10000) / 10000,
    totalCny: Math.round(unitPrice * durationSec * 10000) / 10000,
    currency: settings.currency || 'CNY',
  }
}

export interface ModelPricing {
  label: string
  inputPer1M: number
  cachedInputPer1M: number
  outputPer1M: number
}

const MODEL_PRICING_MAP: Record<string, ModelPricing> = {
  'gpt-6.1-terra': {
    label: 'GPT-6.1 Terra ($1.00 in / $5.00 out por 1M)',
    inputPer1M: 1.0,
    cachedInputPer1M: 0.05,
    outputPer1M: 5.0,
  },
  'gpt-6-luna': {
    label: 'GPT-6 Luna ($0.10 in / $0.50 out por 1M)',
    inputPer1M: 0.1,
    cachedInputPer1M: 0.01,
    outputPer1M: 0.5,
  },
  'gpt-6.2-sol': {
    label: 'GPT-6.2 Sol ($2.00 in / $10.00 out por 1M)',
    inputPer1M: 2.0,
    cachedInputPer1M: 0.1,
    outputPer1M: 10.0,
  },
  'gpt-4o-mini': {
    label: 'GPT-4o Mini ($0.15 in / $0.60 out por 1M)',
    inputPer1M: 0.15,
    cachedInputPer1M: 0.075,
    outputPer1M: 0.6,
  },
  'gpt-4o': {
    label: 'GPT-4o ($2.50 in / $10.00 out por 1M)',
    inputPer1M: 2.5,
    cachedInputPer1M: 1.25,
    outputPer1M: 10.0,
  },
}

export function getOpenAiModelPricing(modelId: string): ModelPricing {
  const normalized = (modelId || '').trim().toLowerCase()
  if (MODEL_PRICING_MAP[normalized]) return MODEL_PRICING_MAP[normalized]
  for (const [key, pricing] of Object.entries(MODEL_PRICING_MAP)) {
    if (normalized.startsWith(key)) return pricing
  }
  return MODEL_PRICING_MAP['gpt-6.1-terra']
}

export function computeOpenAiUsageCost(params: {
  model: string
  inputTokens: number
  cachedInputTokens?: number
  outputTokens: number
}) {
  const pricing = getOpenAiModelPricing(params.model)
  const safeInput = Math.max(0, params.inputTokens || 0)
  const safeOutput = Math.max(0, params.outputTokens || 0)
  const cached = Math.min(Math.max(0, params.cachedInputTokens || 0), safeInput)
  const uncachedInput = Math.max(0, safeInput - cached)

  const inputCostUsd =
    (uncachedInput / 1_000_000) * pricing.inputPer1M +
    (cached / 1_000_000) * pricing.cachedInputPer1M
  const outputCostUsd = (safeOutput / 1_000_000) * pricing.outputPer1M
  const estimatedCostUsd = Number((inputCostUsd + outputCostUsd).toFixed(6))

  return {
    inputCostUsd: Number(inputCostUsd.toFixed(6)),
    outputCostUsd: Number(outputCostUsd.toFixed(6)),
    estimatedCostUsd,
    ratesLabel: pricing.label,
  }
}

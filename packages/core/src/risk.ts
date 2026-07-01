import type { RiskLevel } from './types.js'

export const riskWeight: Record<RiskLevel, number> = {
  high: 3,
  medium: 2,
  low: 1,
}

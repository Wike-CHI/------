import api from './axios'

export interface ABTest {
  id: string
  name: string
  description: string
  toolId: string
  toolName: string
  status: 'draft' | 'running' | 'paused' | 'completed'
  variants: {
    id: string
    name: string
    prompt: string
    weight: number
  }[]
  startDate?: string
  endDate?: string
  winnerVariantId?: string
  stats?: {
    impressions: number
    conversions: number
    conversionRate: number
  }
  createdAt: string
  updatedAt: string
}

export const getABTestsByTool = (toolId: string) => {
  return api.get(`/api/ab-tests/tool/${toolId}`)
}

export const getABTestDetail = (testId: string) => {
  return api.get(`/api/ab-tests/${testId}`)
}

export const createABTest = (data: Partial<ABTest>) => {
  return api.post('/api/ab-tests/tool/0', data)
}

export const startABTest = (testId: string) => {
  return api.post(`/api/ab-tests/${testId}/start`)
}

export const completeABTest = (testId: string, winnerVariantId: string) => {
  return api.post(`/api/ab-tests/${testId}/complete`, { winnerVariantId })
}

export const pauseABTest = (testId: string) => {
  return api.post(`/api/ab-tests/${testId}/pause`)
}

export const getABTestStats = (testId: string) => {
  return api.get(`/api/ab-tests/${testId}/stats`)
}

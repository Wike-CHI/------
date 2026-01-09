import api from './axios'

export interface ToolUsageStats {
  toolId: string
  toolName: string
  totalGenerations: number
  successRate: number
  avgCreditsUsed: number
}

export interface UserCreditsStats {
  userId: string
  username: string
  totalCreditsUsed: number
  generationCount: number
}

export const getToolUsageStats = (params?: { startDate?: string; endDate?: string }) => {
  return api.get('/api/ai-stats/tool-usage', { params })
}

export const getUserCreditsStats = (userId: string) => {
  return api.get(`/api/ai-stats/user-credits/${userId}`)
}

export const getAllUserCreditsStats = (params?: { page?: number; pageSize?: number }) => {
  return api.get('/api/ai-stats/all-user-credits', { params })
}

export const getPersonalStats = () => {
  return api.get('/api/ai-stats/personal')
}

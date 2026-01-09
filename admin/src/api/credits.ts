import api from './axios'

export interface CreditTransaction {
  id: string
  userId: string
  username: string
  type: string
  amount: number
  balance: number
  reason: string
  createdAt: string
}

export interface CreditStats {
  totalCredits: number
  frozenCredits: number
  totalUsers: number
  todayUsage: number
  monthUsage: number
}

export const getCreditsHistory = (params?: { page?: number; pageSize?: number; keyword?: string; type?: string; startDate?: string; endDate?: string }) => {
  return api.get('/api/credits', { params })
}

export const getCreditBalance = () => {
  return api.get('/api/credits/balance')
}

export const getCreditStats = () => {
  return api.get('/api/credits/stats')
}

export const getCreditTypeStats = () => {
  return api.get('/api/credits/type-stats')
}

export const getLeaderboard = (params?: { limit?: number }) => {
  return api.get('/api/credits/leaderboard', { params })
}

export const exportCredits = (params?: Record<string, unknown>) => {
  return api.get('/api/credits/export', { params })
}

// 管理员接口
export const getAllTransactions = (params?: { page?: number; pageSize?: number; keyword?: string; userId?: string }) => {
  return api.get('/api/credits/transactions', { params })
}

export const getCreditFlows = (params?: { page?: number; pageSize?: number }) => {
  return api.get('/api/credits/flows', { params })
}

export const adjustUserCredits = (userId: string, data: { credits: number; reason: string }) => {
  return api.post(`/api/credits/${userId}/adjust-credits`, data)
}

export const batchAdjustCredits = (data: { userIds: string[]; credits: number; reason: string }) => {
  return api.post('/api/credits/batch-adjust', data)
}

export const freezeCredits = (userId: string, data: { credits: number; reason: string }) => {
  return api.post(`/api/credits/${userId}/freeze`, data)
}

export const unfreezeCredits = (userId: string, data: { credits: number; reason: string }) => {
  return api.post(`/api/credits/${userId}/unfreeze`, data)
}

export const grantRewardCredits = (userId: string, data: { credits: number; reason: string }) => {
  return api.post(`/api/credits/${userId}/reward/grant`, data)
}

export const deductRewardCredits = (userId: string, data: { credits: number; reason: string }) => {
  return api.post(`/api/credits/${userId}/reward/deduct`, data)
}

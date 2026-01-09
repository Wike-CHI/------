import api from './axios'

export interface SubscriptionPlan {
  id: string
  name: string
  description: string
  price: number
  duration: number
  durationUnit: 'day' | 'month' | 'year'
  credits: number
  features: string[]
  sortOrder: number
  enabled: boolean
}

export interface Subscription {
  id: string
  userId: string
  username: string
  planId: string
  planName: string
  status: 'active' | 'expired' | 'cancelled'
  startedAt: string
  expiredAt: string
  autoRenew: boolean
}

export const getSubscriptionPlans = () => {
  return api.get('/api/subscriptions/plans')
}

export const createPlan = (data: Partial<SubscriptionPlan>) => {
  return api.post('/api/subscriptions/plans', data)
}

export const updatePlan = (id: string, data: Partial<SubscriptionPlan>) => {
  return api.put(`/api/subscriptions/plans/${id}`, data)
}

export const deletePlan = (id: string) => {
  return api.delete(`/api/subscriptions/plans/${id}`)
}

export const getCurrentSubscription = () => {
  return api.get('/api/subscriptions/current')
}

// 管理员接口
export const getAdminSubscriptionStats = () => {
  return api.get('/api/subscriptions/admin/stats')
}

export const getExpiringUsers = (params?: { days?: number }) => {
  return api.get('/api/subscriptions/admin/expiring-users', { params })
}

export const getFrozenCreditsExpiring = (params?: { days?: number }) => {
  return api.get('/api/subscriptions/admin/frozen-credits-expiring', { params })
}

export const sendExpiryNotification = (userId: string) => {
  return api.post(`/api/subscriptions/admin/notify-expiry`, { userId })
}

export const sendCreditFreezeNotification = (userId: string) => {
  return api.post(`/api/subscriptions/admin/notify-credit-freeze`, { userId })
}

export const cleanUserFrozenCredits = (userId: string) => {
  return api.post(`/api/subscriptions/admin/clean-user-frozen-credits/${userId}`)
}

export const cancelSubscription = (id: string, reason?: string) => {
  return api.post(`/api/subscriptions/${id}/cancel`, { reason })
}

export const renewSubscription = (id: string) => {
  return api.post(`/api/subscriptions/${id}/renew`)
}

export const batchOperateSubscription = (data: { ids: string[]; action: string }) => {
  return api.post('/api/subscriptions/batch', data)
}

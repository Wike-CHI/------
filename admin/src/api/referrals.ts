import api from './axios'

export interface ReferralRecord {
  id: string
  referrerId: string
  referrerName: string
  refereeId: string
  refereeName: string
  rewardCredits: number
  status: 'pending' | 'completed'
  createdAt: string
}

export interface ReferralStats {
  totalReferrals: number
  pendingReferrals: number
  completedReferrals: number
  totalRewardCredits: number
}

// 管理员接口
export const getReferralOverview = () => {
  return api.get('/api/admin/referral/overview')
}

export const getReferralList = (params?: { page?: number; pageSize?: number; keyword?: string }) => {
  return api.get('/api/admin/referral/list', { params })
}

export const getInviteRecords = (params?: { page?: number; pageSize?: number; keyword?: string }) => {
  return api.get('/api/admin/referral/invite-records', { params })
}

export const getTopReferrers = (params?: { limit?: number }) => {
  return api.get('/api/admin/referral/top-referrers', { params })
}

export const getUserReferralDetail = (userId: string) => {
  return api.get(`/api/admin/referral/user/${userId}`)
}

export const deleteReferralRelation = (userId: string) => {
  return api.delete(`/api/admin/referral/relation/${userId}`)
}

export const getReferralChartData = (params?: { startDate?: string; endDate?: string }) => {
  return api.get('/api/admin/referral/chart-data', { params })
}

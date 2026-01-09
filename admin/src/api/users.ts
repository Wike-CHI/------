import api from './axios'

export interface User {
  id: string
  username: string
  phone: string
  email?: string
  avatar?: string
  credits: number
  frozenCredits: number
  status: 'active' | 'banned' | 'deleted'
  createdAt: string
  lastLoginAt?: string
  referralCode?: string
  subscription?: {
    planName: string
    expiredAt: string
    status: string
  }
}

export interface UsersParams {
  page?: number
  pageSize?: number
  keyword?: string
  status?: string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export const getUsers = (params: UsersParams) => {
  return api.get('/api/users', { params })
}

export const getUserStats = () => {
  return api.get('/api/users/stats')
}

export const getUserDetail = (id: string) => {
  return api.get(`/api/users/${id}`)
}

export const updateUser = (id: string, data: Partial<User>) => {
  return api.put(`/api/users/${id}`, data)
}

export const deleteUser = (id: string) => {
  return api.delete(`/api/users/${id}`)
}

export const getUserCredits = (id: string, params?: { page?: number; pageSize?: number }) => {
  return api.get(`/api/users/${id}/credits`, { params })
}

export const getUserGenerations = (id: string, params?: { page?: number; pageSize?: number }) => {
  return api.get(`/api/users/${id}/generations`, { params })
}

export const adjustUserCredits = (id: string, data: { credits: number; reason: string }) => {
  return api.post(`/api/users/${id}/adjust-credits`, data)
}

export const getUserSubscription = (id: string) => {
  return api.get(`/api/users/${id}/subscription`)
}

export const batchOperateUsers = (data: { ids: string[]; action: string }) => {
  return api.post('/api/users/batch', data)
}

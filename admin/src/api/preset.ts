import api from './axios'

export interface Preset {
  id: string
  name: string
  description: string
  thumbnail?: string
  prompt: string
  category: string
  tags: string[]
  sortOrder: number
  isPublic: boolean
  usageCount: number
  createdAt: string
  updatedAt: string
}

export const getPresets = (params?: { page?: number; pageSize?: number; keyword?: string; category?: string }) => {
  return api.get('/api/presets', { params })
}

export const getAdminPresets = (params?: { page?: number; pageSize?: number; keyword?: string }) => {
  return api.get('/api/presets/admin', { params })
}

export const getPresetDetail = (id: string) => {
  return api.get(`/api/presets/${id}`)
}

export const createPreset = (data: Partial<Preset>) => {
  return api.post('/api/presets', data)
}

export const updatePreset = (id: string, data: Partial<Preset>) => {
  return api.put(`/api/presets/${id}`, data)
}

export const deletePreset = (id: string) => {
  return api.delete(`/api/presets/${id}`)
}

export const updatePresetOrder = (data: { ids: string[]; sortOrders: number[] }) => {
  return api.patch('/api/presets/order', data)
}

export const batchDeletePresets = (ids: string[]) => {
  return api.post('/api/presets/batch-delete', { ids })
}

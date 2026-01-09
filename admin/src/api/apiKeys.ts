import api from './axios'

export interface APIKey {
  id: string
  name: string
  key: string
  description?: string
  permissions: string[]
  lastUsedAt?: string
  expiresAt?: string
  isDefault: boolean
  createdAt: string
}

export const getAPIKeys = () => {
  return api.get('/api/api-keys')
}

export const getAPIKeyDetail = (id: string) => {
  return api.get(`/api/api-keys/${id}`)
}

export const createAPIKey = (data: { name: string; description?: string; permissions?: string[]; expiresAt?: string }) => {
  return api.post('/api/api-keys', data)
}

export const updateAPIKey = (id: string, data: Partial<APIKey>) => {
  return api.put(`/api/api-keys/${id}`, data)
}

export const deleteAPIKey = (id: string) => {
  return api.delete(`/api/api-keys/${id}`)
}

export const setDefaultAPIKey = (id: string) => {
  return api.post(`/api/api-keys/${id}/set-default`)
}

export const testAPIKey = (id: string) => {
  return api.post(`/api/api-keys/${id}/test`)
}

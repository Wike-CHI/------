import api from './axios'

export interface AIModel {
  id: string
  name: string
  vendor: string
  modelId: string
  type: string
  enabled: boolean
  maxTokens: number
  contextLength: number
  pricing: {
    input: number
    output: number
  }
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export const getAIModels = (params?: { page?: number; pageSize?: number; keyword?: string }) => {
  return api.get('/api/ai-models', { params })
}

export const getAIModelDetail = (id: string) => {
  return api.get(`/api/ai-models/${id}`)
}

export const createAIModel = (data: Partial<AIModel>) => {
  return api.post('/api/ai-models', data)
}

export const updateAIModel = (id: string, data: Partial<AIModel>) => {
  return api.put(`/api/ai-models/${id}`, data)
}

export const deleteAIModel = (id: string) => {
  return api.delete(`/api/ai-models/${id}`)
}

export const getModelVendors = () => {
  return api.get('/api/ai-models/meta/vendors')
}

export const getModelStats = () => {
  return api.get('/api/ai-models/meta/stats')
}

export const getToolBindings = (toolId: string) => {
  return api.get(`/api/ai-models/tool/${toolId}/bindings`)
}

export const bindModelToTool = (toolId: string, data: { modelId: string }) => {
  return api.post(`/api/ai-models/tool/${toolId}/bind`, data)
}

export const unbindModel = (bindingId: string) => {
  return api.delete(`/api/ai-models/binding/${bindingId}`)
}

export const setDefaultModel = (bindingId: string) => {
  return api.post(`/api/ai-models/binding/${bindingId}/set-default`)
}

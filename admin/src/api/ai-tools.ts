import api from './axios'

export interface AITool {
  id: string
  name: string
  key: string
  description: string
  category: string
  type: string
  enabled: boolean
  creditsPerGeneration: number
  promptTemplate?: string
  modelBindings?: {
    modelId: string
    modelName: string
    isDefault: boolean
  }[]
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface AIToolsParams {
  page?: number
  pageSize?: number
  keyword?: string
  category?: string
  enabled?: boolean
}

export const getAITools = (params?: AIToolsParams) => {
  return api.get('/api/ai-tools', { params })
}

export const getEnabledAITools = () => {
  return api.get('/api/ai-tools/enabled')
}

export const getAIToolDetail = (id: string) => {
  return api.get(`/api/ai-tools/${id}`)
}

export const createAITool = (data: Partial<AITool>) => {
  return api.post('/api/ai-tools', data)
}

export const updateAITool = (id: string, data: Partial<AITool>) => {
  return api.put(`/api/ai-tools/${id}`, data)
}

export const deleteAITool = (id: string) => {
  return api.delete(`/api/ai-tools/${id}`)
}

export const toggleAITool = (id: string) => {
  return api.post(`/api/ai-tools/${id}/toggle`)
}

export const getToolCategories = () => {
  return api.get('/api/ai-tools/meta/categories')
}

export const getToolTypes = () => {
  return api.get('/api/ai-tools/meta/types')
}

export const testAITool = (id: string, data: { prompt: string }) => {
  return api.post(`/api/ai-tools/${id}/test`, data)
}

export const previewPrompt = (id: string, data: { prompt: string }) => {
  return api.post(`/api/ai-tools/${id}/preview-prompt`, data)
}

export const batchOperateTools = (data: { ids: string[]; action: string }) => {
  return api.post('/api/ai-tools/batch', data)
}

import api from './axios'

export interface PromptTemplate {
  id: string
  name: string
  description: string
  content: string
  category: string
  tags: string[]
  variables: string[]
  usageCount: number
  createdAt: string
  updatedAt: string
}

export const getPromptTemplates = (params?: { page?: number; pageSize?: number; keyword?: string; category?: string }) => {
  return api.get('/api/prompt-templates', { params })
}

export const getPromptTemplateDetail = (id: string) => {
  return api.get(`/api/prompt-templates/${id}`)
}

export const createPromptTemplate = (data: Partial<PromptTemplate>) => {
  return api.post('/api/prompt-templates', data)
}

export const updatePromptTemplate = (id: string, data: Partial<PromptTemplate>) => {
  return api.put(`/api/prompt-templates/${id}`, data)
}

export const deletePromptTemplate = (id: string) => {
  return api.delete(`/api/prompt-templates/${id}`)
}

export const applyTemplateToTool = (templateId: string, toolId: string) => {
  return api.post(`/api/prompt-templates/${templateId}/apply`, { toolId })
}

export const getTemplateCategories = () => {
  return api.get('/api/prompt-templates/meta/categories')
}

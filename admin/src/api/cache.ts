import api from './axios'

export const getCacheHealth = () => {
  return api.get('/api/cache/health')
}

export const getTodayStats = () => {
  return api.get('/api/cache/stats/today')
}

export const getGenerationLeaderboard = (params?: { limit?: number }) => {
  return api.get('/api/cache/leaderboard/generations', { params })
}

export const getCreditsLeaderboard = (params?: { limit?: number }) => {
  return api.get('/api/cache/leaderboard/credits', { params })
}

export const refreshPlatformConfig = () => {
  return api.post('/api/cache/refresh/platform-config')
}

export const refreshModelConfig = () => {
  return api.post('/api/cache/refresh/model-config')
}

export const refreshToolsList = () => {
  return api.post('/api/cache/refresh/tools-list')
}

export const clearCache = (data?: { namespace?: string }) => {
  return api.post('/api/cache/clear', data)
}

export const getCacheStats = () => {
  return api.get('/api/cache/stats')
}

export const getNamespaceStats = (namespace: string) => {
  return api.get(`/api/cache/stats/${namespace}`)
}

export const getCachePerformance = () => {
  return api.get('/api/cache/performance')
}

export const resetCacheStats = () => {
  return api.post('/api/cache/stats/reset')
}

export const getWarmupStatus = () => {
  return api.get('/api/cache/warmup/status')
}

export const triggerWarmup = () => {
  return api.post('/api/cache/warmup')
}

export const getNamespaces = () => {
  return api.get('/api/cache/namespaces')
}

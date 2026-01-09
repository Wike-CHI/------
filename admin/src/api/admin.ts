import api from './axios'

// 仪表板统计
export const getDashboardStats = () => {
  return api.get('/api/admin/dashboard/stats')
}

export const getDashboardCharts = () => {
  return api.get('/api/admin/dashboard/charts')
}

export const getDashboardActivities = () => {
  return api.get('/api/admin/dashboard/activities')
}

// 缓存管理
export const getCacheStats = () => {
  return api.get('/api/cache/stats')
}

export const clearCache = () => {
  return api.post('/api/cache/clear')
}

export const refreshPlatformConfig = () => {
  return api.post('/api/cache/refresh/platform-config')
}

export const refreshToolsList = () => {
  return api.post('/api/cache/refresh/tools-list')
}

export const getCachePerformance = () => {
  return api.get('/api/cache/performance')
}

// 在线用户
export const getOnlineStats = () => {
  return api.get('/api/admin/online/stats')
}

export const getOnlineUsers = () => {
  return api.get('/api/admin/online')
}

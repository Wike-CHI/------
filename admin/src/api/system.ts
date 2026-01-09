import api from './axios'

export const getSystemConfig = () => {
  return api.get('/api/system/config')
}

export const updateSystemConfig = (data: Record<string, unknown>) => {
  return api.post('/api/system/config', data)
}

export const batchUpdateConfig = (data: Record<string, unknown>) => {
  return api.post('/api/system/config/batch', data)
}

export const resetConfig = () => {
  return api.post('/api/system/config/reset')
}

export const getSystemStats = () => {
  return api.get('/api/system/stats')
}

export const getPrivacyPolicy = () => {
  return api.get('/api/system/privacy-policy')
}

export const getServiceAgreement = () => {
  return api.get('/api/system/service-agreement')
}

export const getReferralRules = () => {
  return api.get('/api/system/referral-rules')
}

export const getSiteConfig = () => {
  return api.get('/api/system/site-config')
}

export const backupDatabase = () => {
  return api.post('/api/system/database/backup')
}

export const optimizeDatabase = () => {
  return api.post('/api/system/database/optimize')
}

export const rebuildIndexes = () => {
  return api.post('/api/system/database/rebuild-indexes')
}

export const getDatabaseStats = () => {
  return api.get('/api/system/database/stats')
}

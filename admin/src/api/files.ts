import api from './axios'

export const uploadImage = (file: File) => {
  const formData = new FormData()
  formData.append('file', file)
  return api.post('/api/files/upload/image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export const uploadFile = (file: File) => {
  const formData = new FormData()
  formData.append('file', file)
  return api.post('/api/files/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export const getSiteResource = (filename: string) => {
  return api.get(`/api/files/site-resource/${filename}`)
}

export const getPlaceholder = (filename: string) => {
  return api.get(`/api/files/placeholder/${filename}`)
}

import api from './axios'

export interface LoginParams {
  username: string
  password: string
}

export interface LoginResult {
  success: boolean
  data: {
    accessToken: string
    refreshToken: string
    user: {
      id: string
      username: string
      email: string
      role: string
    }
  }
  message: string
}

export const login = (data: LoginParams) => {
  return api.post<LoginResult>('/auth/admin-login', data)
}

export const getCurrentUser = () => {
  return api.get('/auth/me')
}

export const logout = () => {
  return api.post('/auth/logout')
}

export const refreshToken = () => {
  return api.post('/auth/refresh')
}

import api from './axios'

export interface PaymentOrder {
  id: string
  orderNo: string
  userId: string
  username: string
  amount: number
  status: 'pending' | 'success' | 'failed' | 'closed'
  paymentMethod: string
  createdAt: string
  paidAt?: string
}

export const getOrders = (params?: { page?: number; pageSize?: number; keyword?: string; status?: string }) => {
  return api.get('/api/payments/orders', { params })
}

export const getOrderStatus = (orderNo: string) => {
  return api.get(`/api/payments/orders/${orderNo}/status`)
}

// 管理员接口
export const getAdminOrders = (params?: { page?: number; pageSize?: number; keyword?: string; status?: string; startDate?: string; endDate?: string }) => {
  return api.get('/api/payments/admin/orders', { params })
}

export const getAdminPaymentStats = () => {
  return api.get('/api/payments/admin/stats')
}

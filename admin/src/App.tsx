import { useEffect, Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Spin } from 'antd'
import { useAuthStore } from '@/store/authStore'
import { AdminLayout } from '@/components/Layout/AdminLayout'

const LoginPage = lazy(() => import('@/pages/Login').then(m => ({ default: m.LoginPage })))
const DashboardPage = lazy(() => import('@/pages/Dashboard').then(m => ({ default: m.DashboardPage })))
const UsersPage = lazy(() => import('@/pages/Users').then(m => ({ default: m.UsersPage })))
const AIToolsPage = lazy(() => import('@/pages/AITools').then(m => ({ default: m.AIToolsPage })))
const AIModelsPage = lazy(() => import('@/pages/AIModels').then(m => ({ default: m.AIModelsPage })))
const CreditsPage = lazy(() => import('@/pages/Credits').then(m => ({ default: m.CreditsPage })))
const PaymentsPage = lazy(() => import('@/pages/Payments').then(m => ({ default: m.PaymentsPage })))
const SubscriptionsPage = lazy(() => import('@/pages/Subscriptions').then(m => ({ default: m.SubscriptionsPage })))
const ReferralsPage = lazy(() => import('@/pages/Referrals').then(m => ({ default: m.ReferralsPage })))
const PresetsPage = lazy(() => import('@/pages/Presets').then(m => ({ default: m.PresetsPage })))
const PromptTemplatesPage = lazy(() => import('@/pages/PromptTemplates').then(m => ({ default: m.PromptTemplatesPage })))
const SystemConfigPage = lazy(() => import('@/pages/System/Config').then(m => ({ default: m.SystemConfigPage })))
const DatabasePage = lazy(() => import('@/pages/System/Database').then(m => ({ default: m.DatabasePage })))
const CachePage = lazy(() => import('@/pages/Cache').then(m => ({ default: m.CachePage })))
const APIKeysPage = lazy(() => import('@/pages/APIKeys').then(m => ({ default: m.APIKeysPage })))
const ABTestsPage = lazy(() => import('@/pages/ABTests').then(m => ({ default: m.ABTestsPage })))
const StatisticsPage = lazy(() => import('@/pages/Statistics').then(m => ({ default: m.StatisticsPage })))
const FilesPage = lazy(() => import('@/pages/Files').then(m => ({ default: m.FilesPage })))

const LoadingFallback = () => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
    <Spin size="large" tip="加载中..." />
  </div>
)

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

const App: React.FC = () => {
  const { isAuthenticated } = useAuthStore()

  useEffect(() => {
    const token = localStorage.getItem('admin_token')
    const userStr = localStorage.getItem('admin_user')
    if (token && userStr) {
      useAuthStore.getState().setAuth(token, JSON.parse(userStr))
    }
  }, [])

  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route path="/login" element={
            isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />
          } />
          <Route path="/" element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/stats" element={<UsersPage />} />
            <Route path="ai-tools" element={<AIToolsPage />} />
            <Route path="ai-models" element={<AIModelsPage />} />
            <Route path="credits" element={<CreditsPage />} />
            <Route path="credits/adjust" element={<CreditsPage />} />
            <Route path="credits/stats" element={<CreditsPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="subscriptions" element={<SubscriptionsPage />} />
            <Route path="referrals" element={<ReferralsPage />} />
            <Route path="presets" element={<PresetsPage />} />
            <Route path="prompt-templates" element={<PromptTemplatesPage />} />
            <Route path="system/config" element={<SystemConfigPage />} />
            <Route path="system/database" element={<DatabasePage />} />
            <Route path="cache" element={<CachePage />} />
            <Route path="api-keys" element={<APIKeysPage />} />
            <Route path="ab-tests" element={<ABTestsPage />} />
            <Route path="statistics" element={<StatisticsPage />} />
            <Route path="files" element={<FilesPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

export default App

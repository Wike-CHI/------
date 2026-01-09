import { Layout } from 'antd'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { AdminHeader } from './Header'

const { Content } = Layout

export const AdminLayout: React.FC = () => {
  return (
    <Layout className="admin-layout">
      <Sidebar />
      <Layout>
        <AdminHeader />
        <Content className="admin-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}

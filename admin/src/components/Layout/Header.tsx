import { Layout, Dropdown, Avatar, Button, Space } from 'antd'
import {
  UserOutlined,
  LogoutOutlined,
  BellOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import type { MenuProps } from 'antd'

const { Header } = Layout

export const AdminHeader: React.FC = () => {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: '个人资料',
    },
    {
      key: 'settings',
      icon: <SettingOutlined />,
      label: '系统设置',
    },
    {
      type: 'divider',
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      danger: true,
      onClick: handleLogout,
    },
  ]

  return (
    <Header className="admin-header">
      <div></div>
      <Space size={16}>
        <Button type="text" icon={<BellOutlined style={{ fontSize: 18 }} />}>
          <span style={{ marginLeft: 4 }}>通知</span>
        </Button>
        <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
          <Space style={{ cursor: 'pointer' }}>
            <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#2563EB' }} />
            <span>{user?.username || '管理员'}</span>
          </Space>
        </Dropdown>
      </Space>
    </Header>
  )
}

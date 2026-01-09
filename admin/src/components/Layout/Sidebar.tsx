import { Layout, Menu } from 'antd'
import {
  DashboardOutlined,
  UserOutlined,
  ToolOutlined,
  ApiOutlined,
  DollarOutlined,
  CreditCardOutlined,
  RocketOutlined,
  TeamOutlined,
  AppstoreOutlined,
  SettingOutlined,
  SafetyCertificateOutlined,
  ExperimentOutlined,
  BarChartOutlined,
} from '@ant-design/icons'
import { useNavigate, useLocation } from 'react-router-dom'
import type { MenuProps } from 'antd'

const { Sider } = Layout

const menuItems: MenuProps['items'] = [
  {
    key: '/dashboard',
    icon: <DashboardOutlined />,
    label: '仪表板',
  },
  {
    key: 'users',
    icon: <UserOutlined />,
    label: '用户管理',
    children: [
      { key: '/users', label: '用户列表' },
      { key: '/users/stats', label: '用户统计' },
    ],
  },
  {
    key: '/ai-tools',
    icon: <ToolOutlined />,
    label: 'AI 工具',
  },
  {
    key: '/ai-models',
    icon: <ApiOutlined />,
    label: 'AI 模型',
  },
  {
    key: 'credits',
    icon: <DollarOutlined />,
    label: '积分管理',
    children: [
      { key: '/credits', label: '积分流水' },
      { key: '/credits/adjust', label: '积分调整' },
      { key: '/credits/stats', label: '积分统计' },
    ],
  },
  {
    key: '/payments',
    icon: <CreditCardOutlined />,
    label: '支付管理',
  },
  {
    key: '/subscriptions',
    icon: <RocketOutlined />,
    label: '订阅管理',
  },
  {
    key: '/referrals',
    icon: <TeamOutlined />,
    label: '推广管理',
  },
  {
    key: 'content',
    icon: <AppstoreOutlined />,
    label: '内容管理',
    children: [
      { key: '/presets', label: '预设管理' },
      { key: '/prompt-templates', label: '提示词模板' },
      { key: '/files', label: '文件管理' },
    ],
  },
  {
    key: 'system',
    icon: <SettingOutlined />,
    label: '系统配置',
    children: [
      { key: '/system/config', label: '基本配置' },
      { key: '/system/database', label: '数据库' },
      { key: '/cache', label: '缓存管理' },
      { key: '/api-keys', label: 'API 密钥' },
    ],
  },
  {
    key: '/ab-tests',
    icon: <ExperimentOutlined />,
    label: 'A/B 测试',
  },
  {
    key: '/statistics',
    icon: <BarChartOutlined />,
    label: 'AI 统计',
  },
  {
    key: '/online',
    icon: <SafetyCertificateOutlined />,
    label: '在线用户',
  },
]

export const Sidebar: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()

  const handleMenuClick: MenuProps['onClick'] = (e) => {
    navigate(e.key)
  }

  return (
    <Sider
      className="admin-sider"
      collapsible
      collapsed={false}
      width={240}
      theme="dark"
    >
      <div className="logo">
        <h1>Kairos</h1>
      </div>
      <Menu
        mode="inline"
        selectedKeys={[location.pathname]}
        defaultOpenKeys={['users', 'credits', 'content', 'system']}
        items={menuItems}
        onClick={handleMenuClick}
        style={{ background: 'transparent', borderRight: 0 }}
      />
    </Sider>
  )
}

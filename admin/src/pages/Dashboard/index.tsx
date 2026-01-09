import { useEffect, useState } from 'react'
import { Row, Col, Card, Statistic, Table, Tag, Spin } from 'antd'
import {
  UserOutlined,
  ToolOutlined,
  DollarOutlined,
  RiseOutlined,
} from '@ant-design/icons'
import { Column, Line } from '@ant-design/charts'
import { getDashboardStats, getDashboardCharts, getDashboardActivities } from '@/api/admin'
import type { ColumnsType } from 'antd/es/table'

interface StatsData {
  totalUsers: number
  activeUsers: number
  totalGenerations: number
  todayGenerations: number
  totalRevenue: number
  todayRevenue: number
  totalCredits: number
  frozenCredits: number
}

interface ChartData {
  date: string
  value: number
  type: string
}

interface Activity {
  id: string
  type: string
  user: string
  description: string
  createdAt: string
}

export const DashboardPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<StatsData | null>(null)
  const [chartData, setChartData] = useState<ChartData[]>([])
  const [activities, setActivities] = useState<Activity[]>([])

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [statsRes, chartsRes, activitiesRes] = await Promise.all([
        getDashboardStats(),
        getDashboardCharts(),
        getDashboardActivities(),
      ])
      if (statsRes.data.success) {
        setStats(statsRes.data.data)
      }
      if (chartsRes.data.success) {
        setChartData(chartsRes.data.data)
      }
      if (activitiesRes.data.success) {
        setActivities(activitiesRes.data.data)
      }
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }

  const generationChartConfig = {
    data: chartData.filter(d => d.type === 'generation'),
    xField: 'date',
    yField: 'value',
    smooth: true,
    color: '#2563EB',
    columnStyle: { radius: [4, 4, 0, 0] },
  }

  const revenueChartConfig = {
    data: chartData.filter(d => d.type === 'revenue'),
    xField: 'date',
    yField: 'value',
    smooth: true,
    color: '#22c55e',
  }

  const activityColumns: ColumnsType<Activity> = [
    {
      title: '时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (text) => new Date(text).toLocaleString('zh-CN'),
    },
    {
      title: '用户',
      dataIndex: 'user',
      key: 'user',
      width: 120,
    },
    {
      title: '操作',
      dataIndex: 'description',
      key: 'description',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 100,
      render: (type) => {
        const colors: Record<string, string> = {
          login: 'blue',
          generation: 'green',
          payment: 'orange',
          subscription: 'purple',
        }
        return <Tag color={colors[type] || 'default'}>{type}</Tag>
      },
    },
  ]

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '100px 0' }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div>
      <div className="page-header">
        <h2>仪表板</h2>
        <p>系统整体数据概览</p>
      </div>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="用户总数"
              value={stats?.totalUsers || 0}
              prefix={<UserOutlined style={{ color: '#2563EB' }} />}
              suffix="人"
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="今日生成"
              value={stats?.todayGenerations || 0}
              prefix={<ToolOutlined style={{ color: '#22c55e' }} />}
              suffix="次"
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="今日收入"
              value={stats?.todayRevenue || 0}
              prefix={<DollarOutlined style={{ color: '#f97316' }} />}
              suffix="元"
              precision={2}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="活跃用户"
              value={stats?.activeUsers || 0}
              prefix={<RiseOutlined style={{ color: '#8b5cf6' }} />}
              suffix="人"
            />
          </Card>
        </Col>
      </Row>

      {/* 图表区域 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={12}>
          <Card title="每日生成量趋势">
            <Column {...generationChartConfig} height={300} />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="每日收入趋势">
            <Line {...revenueChartConfig} height={300} />
          </Card>
        </Col>
      </Row>

      {/* 积分统计和最近活动 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title="积分统计">
            <Row gutter={16}>
              <Col span={12}>
                <Statistic
                  title="总积分余额"
                  value={stats?.totalCredits || 0}
                  valueStyle={{ color: '#2563EB' }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="冻结积分"
                  value={stats?.frozenCredits || 0}
                  valueStyle={{ color: '#ef4444' }}
                />
              </Col>
            </Row>
            <Row gutter={16} style={{ marginTop: 16 }}>
              <Col span={12}>
                <Statistic
                  title="累计生成次数"
                  value={stats?.totalGenerations || 0}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="总收入"
                  value={stats?.totalRevenue || 0}
                  precision={2}
                  prefix="¥"
                />
              </Col>
            </Row>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="最近活动">
            <Table
              dataSource={activities}
              columns={activityColumns}
              pagination={false}
              size="small"
              rowKey="id"
              scroll={{ x: 600 }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

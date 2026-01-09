import { useEffect, useState } from 'react'
import { Table, Card, Statistic, Row, Col, Tag } from 'antd'
import { RocketOutlined } from '@ant-design/icons'
import { getSubscriptionPlans, getAdminSubscriptionStats } from '@/api/subscriptions'
import type { SubscriptionPlan } from '@/api/subscriptions'

export const SubscriptionsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<any>(null)
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [statsRes, plansRes] = await Promise.all([
        getAdminSubscriptionStats(),
        getSubscriptionPlans(),
      ])
      if (statsRes.data.success) setStats(statsRes.data.data)
      if (plansRes.data.success) setPlans(plansRes.data.data)
    } catch (error) {
      console.error('Failed to fetch subscription data:', error)
    } finally {
      setLoading(false)
    }
  }

  const planColumns = [
    { title: '套餐名称', dataIndex: 'name', key: 'name', render: (name: string, record: SubscriptionPlan) => (
      <div>
        <span style={{ fontWeight: 500 }}>{name}</span>
        {!record.enabled && <Tag color="default" style={{ marginLeft: 8 }}>已禁用</Tag>}
      </div>
    )},
    { title: '价格', dataIndex: 'price', key: 'price', width: 100, render: (v: number) => `¥${v}` },
    { title: '时长', dataIndex: 'duration', key: 'duration', width: 100, render: (v: number, r: SubscriptionPlan) => `${v}${r.durationUnit}` },
    { title: '积分', dataIndex: 'credits', key: 'credits', width: 80 },
    { title: '排序', dataIndex: 'sortOrder', key: 'sortOrder', width: 80 },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>订阅管理</h2>
        <p>管理订阅套餐和用户订阅</p>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic title="活跃订阅" value={stats?.activeSubscriptions || 0} prefix={<RocketOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="即将到期" value={stats?.expiringSubscriptions || 0} valueStyle={{ color: '#f97316' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="今日新订阅" value={stats?.todayNewSubscriptions || 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="订阅收入" value={stats?.subscriptionRevenue || 0} prefix="¥" precision={2} />
          </Card>
        </Col>
      </Row>

      <Card title="订阅套餐">
        <Table dataSource={plans} columns={planColumns} rowKey="id" loading={loading} pagination={false} />
      </Card>
    </div>
  )
}

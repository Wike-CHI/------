import { useEffect, useState } from 'react'
import { Table, Card, Statistic, Row, Col, Tag } from 'antd'
import { TeamOutlined } from '@ant-design/icons'
import { getReferralOverview, getReferralList, getTopReferrers } from '@/api/referrals'
import type { ReferralRecord } from '@/api/referrals'
import { Column } from '@ant-design/charts'

export const ReferralsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [overview, setOverview] = useState<any>(null)
  const [referrals, setReferrals] = useState<ReferralRecord[]>([])
  const [topReferrers, setTopReferrers] = useState<any[]>([])

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [overviewRes, listRes, topRes] = await Promise.all([
        getReferralOverview(),
        getReferralList({ page: 1, pageSize: 20 }),
        getTopReferrers({ limit: 10 }),
      ])
      if (overviewRes.data.success) setOverview(overviewRes.data.data)
      if (listRes.data.success) {
        setReferrals(listRes.data.data.list)
      }
      if (topRes.data.success) setTopReferrers(topRes.data.data)
    } catch (error) {
      console.error('Failed to fetch referral data:', error)
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    { title: '推荐人', dataIndex: 'referrerName', key: 'referrerName', width: 120 },
    { title: '被推荐人', dataIndex: 'refereeName', key: 'refereeName', width: 120 },
    { title: '奖励积分', dataIndex: 'rewardCredits', key: 'rewardCredits', width: 100 },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={status === 'completed' ? 'success' : 'orange'}>
          {status === 'completed' ? '已完成' : '待完成'}
        </Tag>
      ),
    },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (t: string) => new Date(t).toLocaleString('zh-CN') },
  ]

  const topChartConfig = {
    data: topReferrers.map(r => ({ name: r.username, value: r.referralCount })),
    xField: 'name',
    yField: 'value',
    color: '#2563EB',
  }

  return (
    <div>
      <div className="page-header">
        <h2>推广管理</h2>
        <p>管理用户推广数据和奖励</p>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic title="总推广数" value={overview?.totalReferrals || 0} prefix={<TeamOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="已完成推广" value={overview?.completedReferrals || 0} valueStyle={{ color: '#22c55e' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="待完成" value={overview?.pendingReferrals || 0} valueStyle={{ color: '#f97316' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="已发放奖励" value={overview?.totalRewardCredits || 0} suffix="积分" />
          </Card>
        </Col>
      </Row>

      <Row gutter={16}>
        <Col span={16}>
          <Card title="推广记录">
            <Table dataSource={referrals} columns={columns} rowKey="id" loading={loading} pagination={{ total: overview?.totalReferrals || 0 }} scroll={{ x: 700 }} />
          </Card>
        </Col>
        <Col span={8}>
          <Card title="推广排行榜">
            <Column {...topChartConfig} height={300} />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

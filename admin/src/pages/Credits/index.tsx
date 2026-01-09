import { useEffect, useState } from 'react'
import { Table, Card, Statistic, Row, Col, DatePicker, Select } from 'antd'
import { DollarOutlined } from '@ant-design/icons'
import { getCreditStats, getCreditsHistory } from '@/api/credits'
import type { CreditTransaction } from '@/api/credits'

const { RangePicker } = DatePicker

export const CreditsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<any>(null)
  const [transactions, setTransactions] = useState<CreditTransaction[]>([])
  const [total, setTotal] = useState(0)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [statsRes, historyRes] = await Promise.all([
        getCreditStats(),
        getCreditsHistory({ page: 1, pageSize: 20 }),
      ])
      if (statsRes.data.success) setStats(statsRes.data.data)
      if (historyRes.data.success) {
        setTransactions(historyRes.data.data.list)
        setTotal(historyRes.data.data.total)
      }
    } catch (error) {
      console.error('Failed to fetch credits data:', error)
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    { title: '时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (t: string) => new Date(t).toLocaleString('zh-CN') },
    { title: '用户', dataIndex: 'username', key: 'username', width: 120 },
    { title: '类型', dataIndex: 'type', key: 'type', width: 100 },
    { title: '变动', dataIndex: 'amount', key: 'amount', width: 100, render: (v: number) => (v > 0 ? `+${v}` : v) },
    { title: '余额', dataIndex: 'balance', key: 'balance', width: 100 },
    { title: '原因', dataIndex: 'reason', key: 'reason' },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>积分管理</h2>
        <p>查看积分流水和统计数据</p>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic title="总积分余额" value={stats?.totalCredits || 0} prefix={<DollarOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="冻结积分" value={stats?.frozenCredits || 0} valueStyle={{ color: '#ef4444' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="今日消耗" value={stats?.todayUsage || 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="本月消耗" value={stats?.monthUsage || 0} />
          </Card>
        </Col>
      </Row>

      <Card>
        <div className="table-actions">
          <Select placeholder="积分类型" style={{ width: 150 }} allowClear />
          <RangePicker />
        </div>
        <Table dataSource={transactions} columns={columns} rowKey="id" loading={loading} pagination={{ total }} scroll={{ x: 900 }} />
      </Card>
    </div>
  )
}

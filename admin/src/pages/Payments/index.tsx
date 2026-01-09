import { useEffect, useState } from 'react'
import { Table, Card, Statistic, Row, Col, Tag, DatePicker, Select } from 'antd'
import { DollarOutlined } from '@ant-design/icons'
import { getAdminOrders, getAdminPaymentStats } from '@/api/payments'
import type { PaymentOrder } from '@/api/payments'

const { RangePicker } = DatePicker

export const PaymentsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<any>(null)
  const [orders, setOrders] = useState<PaymentOrder[]>([])
  const [total, setTotal] = useState(0)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [statsRes, ordersRes] = await Promise.all([
        getAdminPaymentStats(),
        getAdminOrders({ page: 1, pageSize: 20 }),
      ])
      if (statsRes.data.success) setStats(statsRes.data.data)
      if (ordersRes.data.success) {
        setOrders(ordersRes.data.data.list)
        setTotal(ordersRes.data.data.total)
      }
    } catch (error) {
      console.error('Failed to fetch payments data:', error)
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    { title: '订单号', dataIndex: 'orderNo', key: 'orderNo', width: 200 },
    { title: '用户', dataIndex: 'username', key: 'username', width: 120 },
    { title: '金额', dataIndex: 'amount', key: 'amount', width: 100, render: (v: number) => `¥${v.toFixed(2)}` },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => {
        const config: Record<string, { color: string; text: string }> = {
          pending: { color: 'orange', text: '待支付' },
          success: { color: 'green', text: '成功' },
          failed: { color: 'red', text: '失败' },
          closed: { color: 'default', text: '已关闭' },
        }
        return <Tag color={config[status]?.color}>{config[status]?.text || status}</Tag>
      },
    },
    { title: '支付方式', dataIndex: 'paymentMethod', key: 'paymentMethod', width: 100 },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (t: string) => new Date(t).toLocaleString('zh-CN') },
    { title: '支付时间', dataIndex: 'paidAt', key: 'paidAt', width: 180, render: (t: string) => t ? new Date(t).toLocaleString('zh-CN') : '-' },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>支付管理</h2>
        <p>查看和管理支付订单</p>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic title="总订单数" value={stats?.totalOrders || 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="总收入" value={stats?.totalAmount || 0} prefix={<DollarOutlined />} precision={2} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="今日收入" value={stats?.todayAmount || 0} prefix={<DollarOutlined />} precision={2} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="成功订单" value={stats?.successOrders || 0} valueStyle={{ color: '#22c55e' }} />
          </Card>
        </Col>
      </Row>

      <Card>
        <div className="table-actions">
          <Select placeholder="订单状态" style={{ width: 150 }} allowClear options={[
            { value: 'pending', label: '待支付' },
            { value: 'success', label: '成功' },
            { value: 'failed', label: '失败' },
          ]} />
          <RangePicker />
        </div>
        <Table dataSource={orders} columns={columns} rowKey="id" loading={loading} pagination={{ total }} scroll={{ x: 1000 }} />
      </Card>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Card, Row, Col, Table, DatePicker, Select } from 'antd'
import { Column } from '@ant-design/charts'
import { getToolUsageStats, getAllUserCreditsStats } from '@/api/aiStats'

const { RangePicker } = DatePicker

export const StatisticsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [toolStats, setToolStats] = useState<any[]>([])
  const [userStats, setUserStats] = useState<any[]>([])

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [toolRes, userRes] = await Promise.all([
        getToolUsageStats(),
        getAllUserCreditsStats({ page: 1, pageSize: 20 }),
      ])
      if (toolRes.data.success) setToolStats(toolRes.data.data)
      if (userRes.data.success) setUserStats(userRes.data.data.list)
    } catch (error) {
      console.error('Failed to fetch stats:', error)
    } finally {
      setLoading(false)
    }
  }

  const toolColumns = [
    { title: '工具名称', dataIndex: 'toolName', key: 'toolName', width: 150 },
    { title: '总生成次数', dataIndex: 'totalGenerations', key: 'totalGenerations', width: 120 },
    { title: '成功率', dataIndex: 'successRate', key: 'successRate', width: 100, render: (v: number) => `${(v * 100).toFixed(1)}%` },
    { title: '平均消耗积分', dataIndex: 'avgCreditsUsed', key: 'avgCreditsUsed', width: 120 },
  ]

  const userColumns = [
    { title: '用户名', dataIndex: 'username', key: 'username', width: 150 },
    { title: '总消耗积分', dataIndex: 'totalCreditsUsed', key: 'totalCreditsUsed', width: 120 },
    { title: '生成次数', dataIndex: 'generationCount', key: 'generationCount', width: 100 },
  ]

  const chartConfig = {
    data: toolStats.map(t => ({ name: t.toolName, value: t.totalGenerations })),
    xField: 'name',
    yField: 'value',
    color: '#2563EB',
    label: { position: 'top' as const },
  }

  return (
    <div>
      <div className="page-header">
        <h2>AI 统计</h2>
        <p>AI 生成工具使用统计和分析</p>
      </div>

      <Card>
        <div className="table-actions">
          <Select placeholder="时间范围" style={{ width: 150 }} options={[
            { value: '7d', label: '最近 7 天' },
            { value: '30d', label: '最近 30 天' },
            { value: '90d', label: '最近 90 天' },
          ]} />
          <RangePicker />
        </div>
      </Card>

      <Row gutter={16} style={{ marginTop: 16 }}>
        <Col span={16}>
          <Card title="工具使用排行">
            <Column {...chartConfig} height={300} />
          </Card>
        </Col>
        <Col span={8}>
          <Card title="工具统计">
            <Table dataSource={toolStats} columns={toolColumns} rowKey="toolId" loading={loading} pagination={false} size="small" scroll={{ x: 500 }} />
          </Card>
        </Col>
      </Row>

      <Card title="用户积分消费排行" style={{ marginTop: 16 }}>
        <Table dataSource={userStats} columns={userColumns} rowKey="userId" loading={loading} pagination={{ total: 100 }} scroll={{ x: 500 }} />
      </Card>
    </div>
  )
}

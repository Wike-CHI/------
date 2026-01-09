import { useEffect, useState } from 'react'
import { Table, Card, Button, Tag, Empty } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { getABTestsByTool } from '@/api/abTests'

export const ABTestsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [tests, setTests] = useState<any[]>([])

  useEffect(() => {
    fetchTests()
  }, [])

  const fetchTests = async () => {
    setLoading(true)
    try {
      const res = await getABTestsByTool('all')
      if (res.data.success) setTests(res.data.data)
    } catch (error) {
      console.error('Failed to fetch tests:', error)
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    { title: '测试名称', dataIndex: 'name', key: 'name', width: 150, render: (name: string) => <span style={{ fontWeight: 500 }}>{name}</span> },
    { title: '工具', dataIndex: 'toolName', key: 'toolName', width: 120 },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => {
        const colors: Record<string, string> = {
          draft: 'default',
          running: 'processing',
          paused: 'warning',
          completed: 'success',
        }
        const labels: Record<string, string> = { draft: '草稿', running: '进行中', paused: '已暂停', completed: '已完成' }
        return <Tag color={colors[status]}>{labels[status]}</Tag>
      },
    },
    { title: '变体', dataIndex: 'variants', key: 'variants', width: 200, render: (vs: any[]) => vs?.map(v => `${v.name}(${v.weight}%)`).join(' vs ') },
    { title: '转化率', dataIndex: 'stats', key: 'stats', width: 150, render: (s: any) => s ? `${(s.conversionRate * 100).toFixed(1)}%` : '-' },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (t: string) => new Date(t).toLocaleString('zh-CN') },
    {
      title: '操作',
      key: 'action',
      width: 180,
      render: () => (
        <Button size="small">详情</Button>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>A/B 测试</h2>
        <p>管理 AI 工具提示词的 A/B 测试</p>
      </div>

      <Card>
        <div className="table-actions">
          <Button type="primary" icon={<PlusOutlined />}>创建测试</Button>
        </div>
        <Table dataSource={tests} columns={columns} rowKey="id" loading={loading} scroll={{ x: 1000 }} locale={{ emptyText: <Empty description="暂无 A/B 测试" /> }} />
      </Card>
    </div>
  )
}

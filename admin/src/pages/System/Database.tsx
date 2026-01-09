import { useEffect, useState } from 'react'
import { Card, Row, Col, Statistic, Button, Table, message, Space, Tag } from 'antd'
import { DatabaseOutlined, CloudUploadOutlined, ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { getDatabaseStats, backupDatabase, optimizeDatabase, rebuildIndexes } from '@/api/system'

export const DatabasePage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<any>(null)
  const [operating, setOperating] = useState('')

  useEffect(() => {
    fetchStats()
  }, [])

  const fetchStats = async () => {
    setLoading(true)
    try {
      const res = await getDatabaseStats()
      if (res.data.success) setStats(res.data.data)
    } catch (error) {
      console.error('Failed to fetch db stats:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleOperation = async (op: string, fn: () => Promise<any>) => {
    setOperating(op)
    try {
      const res = await fn()
      if (res.data.success) {
        message.success(`${op}成功`)
        fetchStats()
      }
    } catch (error) {
      message.error(`${op}失败`)
    } finally {
      setOperating('')
    }
  }

  const columns = [
    { title: '集合名', dataIndex: 'name', key: 'name', width: 150 },
    { title: '文档数', dataIndex: 'count', key: 'count', width: 120 },
    { title: '索引数', dataIndex: 'indexes', key: 'indexes', width: 100 },
    { title: '大小', dataIndex: 'size', key: 'size', width: 100, render: (v: number) => `${(v / 1024 / 1024).toFixed(2)} MB` },
    { title: '状态', dataIndex: 'status', key: 'status', width: 100, render: (v: string) => <Tag color="success">{v}</Tag> },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>数据库管理</h2>
        <p>数据库备份、优化和索引管理</p>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic title="集合数量" value={stats?.collections || 0} prefix={<DatabaseOutlined />} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="文档总数" value={stats?.totalDocuments || 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="索引总数" value={stats?.totalIndexes || 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="数据库大小" value={stats?.totalSize || 0} suffix="MB" precision={2} />
          </Card>
        </Col>
      </Row>

      <Card title="数据库操作">
        <Space>
          <Button icon={<CloudUploadOutlined />} loading={operating === '备份'} onClick={() => handleOperation('备份', backupDatabase)}>
            备份数据库
          </Button>
          <Button icon={<ReloadOutlined />} loading={operating === '优化'} onClick={() => handleOperation('优化', optimizeDatabase)}>
            优化数据库
          </Button>
          <Button icon={<ThunderboltOutlined />} loading={operating === '重建索引'} onClick={() => handleOperation('重建索引', rebuildIndexes)}>
            重建索引
          </Button>
        </Space>
      </Card>

      <Card title="集合列表" style={{ marginTop: 16 }}>
        <Table dataSource={stats?.collectionsList || []} columns={columns} rowKey="name" loading={loading} pagination={false} />
      </Card>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Card, Button, Table, Tag, message, Row, Col, Statistic, Space, Spin } from 'antd'
import { SyncOutlined, DeleteOutlined } from '@ant-design/icons'
import { getCacheStats, clearCache, refreshPlatformConfig, refreshToolsList, getCachePerformance } from '@/api/cache'

export const CachePage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<any>(null)
  const [performance, setPerformance] = useState<any>(null)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [statsRes, perfRes] = await Promise.all([
        getCacheStats(),
        getCachePerformance(),
      ])
      if (statsRes.data.success) setStats(statsRes.data.data)
      if (perfRes.data.success) setPerformance(perfRes.data.data)
    } catch (error) {
      console.error('Failed to fetch cache data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleClearCache = async () => {
    try {
      const res = await clearCache()
      if (res.data.success) {
        message.success('缓存已清除')
        fetchData()
      }
    } catch (error) {
      message.error('清除失败')
    }
  }

  const handleRefresh = async (type: 'config' | 'tools') => {
    try {
      const res = type === 'config' ? await refreshPlatformConfig() : await refreshToolsList()
      if (res.data.success) {
        message.success(`${type === 'config' ? '平台配置' : '工具列表'}已刷新`)
      }
    } catch (error) {
      message.error('刷新失败')
    }
  }

  const columns = [
    { title: '命名空间', dataIndex: 'namespace', key: 'namespace', width: 150 },
    { title: '键数量', dataIndex: 'keyCount', key: 'keyCount', width: 100 },
    { title: '内存使用', dataIndex: 'memoryUsage', key: 'memoryUsage', width: 120 },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => <Tag color={status === 'healthy' ? 'success' : 'warning'}>{status}</Tag>,
    },
  ]

  if (loading) {
    return <Spin size="large" style={{ display: 'block', margin: '100px auto' }} />
  }

  return (
    <div>
      <div className="page-header">
        <h2>缓存管理</h2>
        <p>监控系统缓存状态和性能</p>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={6}>
          <Card>
            <Statistic title="缓存键总数" value={stats?.totalKeys || 0} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="内存使用" value={stats?.memoryUsage || 0} suffix="MB" precision={2} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="命中率" value={performance?.hitRate || 0} suffix="%" precision={2} valueStyle={{ color: performance?.hitRate > 90 ? '#22c55e' : '#f97316' }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="平均响应时间" value={performance?.avgResponseTime || 0} suffix="ms" />
          </Card>
        </Col>
      </Row>

      <Card title="缓存操作">
        <Space>
          <Button icon={<SyncOutlined />} onClick={() => handleRefresh('config')}>刷新平台配置</Button>
          <Button icon={<SyncOutlined />} onClick={() => handleRefresh('tools')}>刷新工具列表</Button>
          <Button icon={<DeleteOutlined />} danger onClick={handleClearCache}>清除所有缓存</Button>
        </Space>
      </Card>

      <Card title="缓存命名空间" style={{ marginTop: 16 }}>
        <Table dataSource={stats?.namespaces || []} columns={columns} rowKey="namespace" pagination={false} />
      </Card>
    </div>
  )
}

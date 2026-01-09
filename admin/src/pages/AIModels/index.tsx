import { useEffect, useState } from 'react'
import { Table, Card, Button, Tag, message } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import { getAIModels, deleteAIModel } from '@/api/ai-models'

export const AIModelsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [models, setModels] = useState<any[]>([])

  useEffect(() => {
    fetchModels()
  }, [])

  const fetchModels = async () => {
    setLoading(true)
    try {
      const res = await getAIModels()
      if (res.data.success) setModels(res.data.data)
    } catch (error) {
      console.error('Failed to fetch models:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await deleteAIModel(id)
      if (res.data.success) {
        message.success('删除成功')
        fetchModels()
      }
    } catch (error) {
      message.error('删除失败')
    }
  }

  const columns = [
    { title: '模型名称', dataIndex: 'name', key: 'name', width: 150, render: (name: string) => <span style={{ fontWeight: 500 }}>{name}</span> },
    { title: '厂商', dataIndex: 'vendor', key: 'vendor', width: 100 },
    { title: '模型 ID', dataIndex: 'modelId', key: 'modelId', width: 150 },
    { title: '类型', dataIndex: 'type', key: 'type', width: 100 },
    { title: '状态', dataIndex: 'enabled', key: 'enabled', width: 80, render: (v: boolean) => <Tag color={v ? 'success' : 'default'}>{v ? '启用' : '禁用'}</Tag> },
    { title: '排序', dataIndex: 'sortOrder', key: 'sortOrder', width: 80 },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: (_: any, record: any) => (
        <>
          <Button size="small" icon={<EditOutlined />} style={{ marginRight: 8 }}>编辑</Button>
          <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)}>删除</Button>
        </>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>AI 模型管理</h2>
        <p>配置和管理 AI 生成模型</p>
      </div>

      <Card>
        <div className="table-actions">
          <Button type="primary" icon={<PlusOutlined />}>添加模型</Button>
        </div>
        <Table dataSource={models} columns={columns} rowKey="id" loading={loading} scroll={{ x: 900 }} />
      </Card>
    </div>
  )
}

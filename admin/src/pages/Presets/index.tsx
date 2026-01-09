import { useEffect, useState } from 'react'
import { Table, Card, Button, Form, Input, message, Tag } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import { getPresets, deletePreset } from '@/api/preset'
import type { Preset } from '@/api/preset'

export const PresetsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [presets, setPresets] = useState<Preset[]>([])

  useEffect(() => {
    fetchPresets()
  }, [])

  const fetchPresets = async () => {
    setLoading(true)
    try {
      const res = await getPresets()
      if (res.data.success) setPresets(res.data.data)
    } catch (error) {
      console.error('Failed to fetch presets:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await deletePreset(id)
      if (res.data.success) {
        message.success('删除成功')
        fetchPresets()
      }
    } catch (error) {
      message.error('删除失败')
    }
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name', width: 150, render: (name: string) => <span style={{ fontWeight: 500 }}>{name}</span> },
    { title: '分类', dataIndex: 'category', key: 'category', width: 100 },
    { title: '使用次数', dataIndex: 'usageCount', key: 'usageCount', width: 100 },
    { title: '公开', dataIndex: 'isPublic', key: 'isPublic', width: 80, render: (v: boolean) => <Tag color={v ? 'success' : 'default'}>{v ? '是' : '否'}</Tag> },
    { title: '排序', dataIndex: 'sortOrder', key: 'sortOrder', width: 80 },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (t: string) => new Date(t).toLocaleString('zh-CN') },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: (_: any, record: Preset) => (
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
        <h2>预设管理</h2>
        <p>管理 AI 生成预设模板</p>
      </div>

      <Card>
        <div className="table-actions">
          <Form layout="inline">
            <Form.Item name="keyword" noStyle>
              <Input placeholder="搜索预设" allowClear style={{ width: 200 }} />
            </Form.Item>
          </Form>
          <Button type="primary" icon={<PlusOutlined />}>添加预设</Button>
        </div>
        <Table dataSource={presets} columns={columns} rowKey="id" loading={loading} scroll={{ x: 1000 }} />
      </Card>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Table, Card, Button, Input, Tag, message } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import { getPromptTemplates, deletePromptTemplate } from '@/api/promptTemplates'
import type { PromptTemplate } from '@/api/promptTemplates'

export const PromptTemplatesPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [templates, setTemplates] = useState<PromptTemplate[]>([])

  useEffect(() => {
    fetchTemplates()
  }, [])

  const fetchTemplates = async () => {
    setLoading(true)
    try {
      const res = await getPromptTemplates()
      if (res.data.success) setTemplates(res.data.data)
    } catch (error) {
      console.error('Failed to fetch templates:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await deletePromptTemplate(id)
      if (res.data.success) {
        message.success('删除成功')
        fetchTemplates()
      }
    } catch (error) {
      message.error('删除失败')
    }
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name', width: 150, render: (name: string) => <span style={{ fontWeight: 500 }}>{name}</span> },
    { title: '分类', dataIndex: 'category', key: 'category', width: 100 },
    { title: '标签', dataIndex: 'tags', key: 'tags', width: 150, render: (tags: string[]) => tags?.map(t => <Tag key={t}>{t}</Tag>) },
    { title: '变量', dataIndex: 'variables', key: 'variables', width: 150, render: (vars: string[]) => vars?.join(', ') },
    { title: '使用次数', dataIndex: 'usageCount', key: 'usageCount', width: 100 },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_: any, record: PromptTemplate) => (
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
        <h2>提示词模板</h2>
        <p>管理提示词模板库</p>
      </div>

      <Card>
        <div className="table-actions">
          <Input placeholder="搜索模板" allowClear style={{ width: 200 }} />
          <Button type="primary" icon={<PlusOutlined />}>添加模板</Button>
        </div>
        <Table dataSource={templates} columns={columns} rowKey="id" loading={loading} scroll={{ x: 800 }} />
      </Card>
    </div>
  )
}

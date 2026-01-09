import { useEffect, useState } from 'react'
import {
  Table,
  Card,
  Button,
  Input,
  Space,
  Tag,
  Modal,
  Form,
  Switch,
  message,
  Dropdown,
  Select,
} from 'antd'
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  MoreOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { getAITools, createAITool, updateAITool, deleteAITool, toggleAITool } from '@/api/ai-tools'
import type { AITool } from '@/api/ai-tools'

export const AIToolsPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [tools, setTools] = useState<AITool[]>([])
  const [keyword, setKeyword] = useState('')
  const [modalVisible, setModalVisible] = useState(false)
  const [editingTool, setEditingTool] = useState<AITool | null>(null)
  const [form] = Form.useForm()

  useEffect(() => {
    fetchTools()
  }, [keyword])

  const fetchTools = async () => {
    setLoading(true)
    try {
      const res = await getAITools({ keyword })
      if (res.data.success) {
        setTools(res.data.data)
      }
    } catch (error) {
      console.error('Failed to fetch tools:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (values: Partial<AITool>) => {
    try {
      if (editingTool) {
        const res = await updateAITool(editingTool.id, values)
        if (res.data.success) {
          message.success('更新成功')
          fetchTools()
          setModalVisible(false)
        }
      } else {
        const res = await createAITool(values)
        if (res.data.success) {
          message.success('创建成功')
          fetchTools()
          setModalVisible(false)
        }
      }
    } catch (error) {
      message.error('操作失败')
    }
  }

  const handleToggle = async (id: string) => {
    try {
      const res = await toggleAITool(id)
      if (res.data.success) {
        message.success('状态已更新')
        fetchTools()
      }
    } catch (error) {
      message.error('操作失败')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await deleteAITool(id)
      if (res.data.success) {
        message.success('删除成功')
        fetchTools()
      }
    } catch (error) {
      message.error('删除失败')
    }
  }

  const openModal = (tool?: AITool) => {
    if (tool) {
      setEditingTool(tool)
      form.setFieldsValue(tool)
    } else {
      setEditingTool(null)
      form.resetFields()
    }
    setModalVisible(true)
  }

  const columns: ColumnsType<AITool> = [
    {
      title: '工具名称',
      dataIndex: 'name',
      key: 'name',
      render: (name, record) => (
        <Space>
          <span style={{ fontWeight: 500 }}>{name}</span>
          <Tag color="blue">{record.key}</Tag>
        </Space>
      ),
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      width: 120,
    },
    {
      title: '单次消耗',
      dataIndex: 'creditsPerGeneration',
      key: 'creditsPerGeneration',
      width: 100,
      render: (credits) => `${credits} 积分`,
    },
    {
      title: '状态',
      dataIndex: 'enabled',
      key: 'enabled',
      width: 80,
      render: (enabled) => (
        <Switch
          checked={enabled}
          onChange={() => handleToggle}
          size="small"
        />
      ),
    },
    {
      title: '排序',
      dataIndex: 'sortOrder',
      key: 'sortOrder',
      width: 80,
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_, record) => (
        <Space>
          <Button size="small" icon={<PlayCircleOutlined />}>
            测试
          </Button>
          <Dropdown
            menu={{
              items: [
                { key: 'edit', icon: <EditOutlined />, label: '编辑', onClick: () => openModal(record) },
                { key: 'delete', icon: <DeleteOutlined />, label: '删除', danger: true, onClick: () => handleDelete(record.id) },
              ],
            }}
          >
            <Button size="small" icon={<MoreOutlined />} />
          </Dropdown>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>AI 工具管理</h2>
        <p>配置和管理 AI 生成工具</p>
      </div>

      <Card>
        <div className="table-actions">
          <Input
            className="search"
            placeholder="搜索工具名称"
            prefix={<SearchOutlined />}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            allowClear
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
            添加工具
          </Button>
        </div>

        <Table
          dataSource={tools}
          columns={columns}
          rowKey="id"
          loading={loading}
          scroll={{ x: 800 }}
        />
      </Card>

      <Modal
        title={editingTool ? '编辑工具' : '添加工具'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item name="name" label="工具名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="key" label="工具 Key" rules={[{ required: true }]}>
            <Input disabled={!!editingTool} />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="category" label="分类">
            <Select placeholder="选择分类" allowClear>
              <Select.Option value="电商">电商</Select.Option>
              <Select.Option value="人像">人像</Select.Option>
              <Select.Option value="场景">场景</Select.Option>
              <Select.Option value="创意">创意</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="creditsPerGeneration" label="单次消耗积分">
            <Input type="number" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">保存</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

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
  InputNumber,
  message,
  Avatar,
  Dropdown,
} from 'antd'
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  MoreOutlined,
  UserOutlined,
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { getUsers, deleteUser, adjustUserCredits } from '@/api/users'
import type { User } from '@/api/users'

export const UsersPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState<User[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [keyword, setKeyword] = useState('')
  const [creditModalVisible, setCreditModalVisible] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [form] = Form.useForm()

  useEffect(() => {
    fetchUsers()
  }, [page, pageSize, keyword])

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const res = await getUsers({ page, pageSize, keyword })
      if (res.data.success) {
        setUsers(res.data.data.list)
        setTotal(res.data.data.total)
      }
    } catch (error) {
      console.error('Failed to fetch users:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await deleteUser(id)
      if (res.data.success) {
        message.success('删除成功')
        fetchUsers()
      }
    } catch (error) {
      message.error('删除失败')
    }
  }

  const handleAdjustCredits = async (values: { credits: number; reason: string }) => {
    if (!selectedUser) return
    try {
      const res = await adjustUserCredits(selectedUser.id, values)
      if (res.data.success) {
        message.success('积分调整成功')
        setCreditModalVisible(false)
        form.resetFields()
        fetchUsers()
      }
    } catch (error) {
      message.error('积分调整失败')
    }
  }

  const openCreditModal = (user: User) => {
    setSelectedUser(user)
    setCreditModalVisible(true)
  }

  const columns: ColumnsType<User> = [
    {
      title: '用户',
      key: 'user',
      render: (_, record) => (
        <Space>
          <Avatar icon={<UserOutlined />} src={record.avatar} />
          <div>
            <div style={{ fontWeight: 500 }}>{record.username}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{record.phone}</div>
          </div>
        </Space>
      ),
    },
    {
      title: '积分',
      dataIndex: 'credits',
      key: 'credits',
      width: 120,
      render: (credits, record) => (
        <Space direction="vertical" size={0}>
          <span>可用: {credits}</span>
          <span style={{ fontSize: 12, color: '#64748b' }}>冻结: {record.frozenCredits}</span>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status) => {
        const colors: Record<string, string> = {
          active: 'success',
          banned: 'error',
          deleted: 'default',
        }
        const labels: Record<string, string> = {
          active: '正常',
          banned: '封禁',
          deleted: '已删除',
        }
        return <Tag color={colors[status]}>{labels[status]}</Tag>
      },
    },
    {
      title: '注册时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (text) => new Date(text).toLocaleString('zh-CN'),
    },
    {
      title: '最后登录',
      dataIndex: 'lastLoginAt',
      key: 'lastLoginAt',
      width: 180,
      render: (text) => text ? new Date(text).toLocaleString('zh-CN') : '-',
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      render: (_, record) => (
        <Space>
          <Button size="small" onClick={() => openCreditModal(record)}>
            调整积分
          </Button>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'edit',
                  icon: <EditOutlined />,
                  label: '编辑用户',
                },
                {
                  key: 'view',
                  label: '查看详情',
                },
                {
                  type: 'divider',
                },
                {
                  key: 'delete',
                  icon: <DeleteOutlined />,
                  label: '删除用户',
                  danger: true,
                  onClick: () => handleDelete(record.id),
                },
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
        <h2>用户管理</h2>
        <p>管理系统用户账号和积分</p>
      </div>

      <Card>
        <div className="table-actions">
          <Input
            className="search"
            placeholder="搜索用户名或手机号"
            prefix={<SearchOutlined />}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            allowClear
          />
          <Button type="primary" icon={<PlusOutlined />}>
            添加用户
          </Button>
        </div>

        <Table
          dataSource={users}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: (p, ps) => {
              setPage(p)
              setPageSize(ps)
            },
          }}
          scroll={{ x: 900 }}
        />
      </Card>

      {/* 积分调整弹窗 */}
      <Modal
        title="调整用户积分"
        open={creditModalVisible}
        onCancel={() => {
          setCreditModalVisible(false)
          form.resetFields()
        }}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={handleAdjustCredits}>
          <Form.Item
            name="credits"
            label="积分数量"
            rules={[{ required: true, message: '请输入积分数量' }]}
            extra="正数为增加，负数为扣除"
          >
            <InputNumber style={{ width: '100%' }} placeholder="请输入积分数量" />
          </Form.Item>
          <Form.Item
            name="reason"
            label="调整原因"
            rules={[{ required: true, message: '请输入调整原因' }]}
          >
            <Input.TextArea rows={3} placeholder="请输入调整原因" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setCreditModalVisible(false)}>取消</Button>
              <Button type="primary" htmlType="submit">
                确认调整
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

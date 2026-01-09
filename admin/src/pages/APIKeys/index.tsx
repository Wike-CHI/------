import { useEffect, useState } from 'react'
import { Table, Card, Button, message, Modal, Input } from 'antd'
import { PlusOutlined, DeleteOutlined, CopyOutlined, CheckOutlined } from '@ant-design/icons'
import { getAPIKeys, createAPIKey, deleteAPIKey } from '@/api/apiKeys'

export const APIKeysPage: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [keys, setKeys] = useState<any[]>([])
  const [modalVisible, setModalVisible] = useState(false)
  const [newKey, setNewKey] = useState<any>(null)
  const [name, setName] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    fetchKeys()
  }, [])

  const fetchKeys = async () => {
    setLoading(true)
    try {
      const res = await getAPIKeys()
      if (res.data.success) setKeys(res.data.data)
    } catch (error) {
      console.error('Failed to fetch keys:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleCreate = async () => {
    try {
      const res = await createAPIKey({ name })
      if (res.data.success) {
        setNewKey(res.data.data)
        fetchKeys()
      }
    } catch (error) {
      message.error('创建失败')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await deleteAPIKey(id)
      if (res.data.success) {
        message.success('删除成功')
        fetchKeys()
      }
    } catch (error) {
      message.error('删除失败')
    }
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name', width: 150 },
    { title: '密钥', dataIndex: 'key', key: 'key', width: 300, render: (k: string) => `sk-***${k.slice(-8)}` },
    { title: '权限', dataIndex: 'permissions', key: 'permissions', width: 150 },
    { title: '最后使用', dataIndex: 'lastUsedAt', key: 'lastUsedAt', width: 180, render: (t: string) => t ? new Date(t).toLocaleString('zh-CN') : '未使用' },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (t: string) => new Date(t).toLocaleString('zh-CN') },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, record: any) => (
        <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)}>删除</Button>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>API 密钥</h2>
        <p>管理 API 访问密钥</p>
      </div>

      <Card>
        <div className="table-actions">
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalVisible(true)}>创建密钥</Button>
        </div>
        <Table dataSource={keys} columns={columns} rowKey="id" loading={loading} scroll={{ x: 1000 }} />
      </Card>

      <Modal title="创建 API 密钥" open={modalVisible} onCancel={() => { setModalVisible(false); setNewKey(null); setName(''); }} footer={null}>
        {newKey ? (
          <div>
            <p style={{ color: '#f97316', marginBottom: 16 }}>请立即复制密钥，离开此页面后将无法再次查看</p>
            <Input value={newKey.key} readOnly addonAfter={<Button type="text" icon={copied ? <CheckOutlined /> : <CopyOutlined />} onClick={() => copyToClipboard(newKey.key)} />} />
            <Button type="primary" style={{ marginTop: 16 }} onClick={() => { setModalVisible(false); setNewKey(null); setName(''); }}>我已保存</Button>
          </div>
        ) : (
          <div>
            <Input placeholder="请输入密钥名称" value={name} onChange={(e) => setName(e.target.value)} style={{ marginBottom: 16 }} />
            <Button type="primary" onClick={handleCreate} disabled={!name}>创建</Button>
          </div>
        )}
      </Modal>
    </div>
  )
}

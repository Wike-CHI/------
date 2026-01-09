import { useState } from 'react'
import { Card, Upload, Button, Table, message, Input } from 'antd'
import { UploadOutlined, SearchOutlined, DeleteOutlined, EyeOutlined } from '@ant-design/icons'
import { uploadImage } from '@/api/files'

export const FilesPage: React.FC = () => {
  const [loading, setLoading] = useState(false)
  const [files, setFiles] = useState<any[]>([])

  const handleUpload = async (file: File) => {
    setLoading(true)
    try {
      const res = await uploadImage(file)
      if (res.data.success) {
        message.success('上传成功')
        setFiles([{ ...res.data.data, createdAt: new Date().toISOString() }, ...files])
      }
    } catch (error) {
      message.error('上传失败')
    } finally {
      setLoading(false)
    }
    return false
  }

  const columns = [
    { title: '文件名', dataIndex: 'filename', key: 'filename', width: 200 },
    { title: '大小', dataIndex: 'size', key: 'size', width: 100, render: (v: number) => `${(v / 1024).toFixed(1)} KB` },
    { title: '类型', dataIndex: 'mimeType', key: 'mimeType', width: 100 },
    { title: '上传时间', dataIndex: 'createdAt', key: 'createdAt', width: 180, render: (t: string) => new Date(t).toLocaleString('zh-CN') },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: () => (
        <>
          <Button size="small" icon={<EyeOutlined />} style={{ marginRight: 8 }}>预览</Button>
          <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
        </>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>文件管理</h2>
        <p>管理上传的图片和文件资源</p>
      </div>

      <Card>
        <div className="table-actions">
          <Input placeholder="搜索文件" prefix={<SearchOutlined />} allowClear style={{ width: 200 }} />
          <Upload showUploadList={false} beforeUpload={handleUpload}>
            <Button type="primary" icon={<UploadOutlined />} loading={loading}>上传文件</Button>
          </Upload>
        </div>
        <Table dataSource={files} columns={columns} rowKey="filename" pagination={{ total: files.length }} />
      </Card>
    </div>
  )
}

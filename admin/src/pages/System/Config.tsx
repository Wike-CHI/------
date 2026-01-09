import { useEffect, useState } from 'react'
import { Card, Form, Input, Button, Switch, message, Tabs, Space } from 'antd'
import { SaveOutlined } from '@ant-design/icons'
import { getSystemConfig, batchUpdateConfig } from '@/api/system'

export const SystemConfigPage: React.FC = () => {
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchConfig()
  }, [])

  const fetchConfig = async () => {
    try {
      const res = await getSystemConfig()
      if (res.data.success) {
        form.setFieldsValue(res.data.data)
      }
    } catch (error) {
      console.error('Failed to fetch config:', error)
    }
  }

  const handleSave = async (values: any) => {
    setSaving(true)
    try {
      const res = await batchUpdateConfig(values)
      if (res.data.success) {
        message.success('保存成功')
      }
    } catch (error) {
      message.error('保存失败')
    } finally {
      setSaving(false)
    }
  }

  const tabItems = [
    {
      key: 'basic',
      label: '基本配置',
      children: (
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="siteName" label="网站名称">
            <Input placeholder="请输入网站名称" />
          </Form.Item>
          <Form.Item name="siteDescription" label="网站描述">
            <Input.TextArea rows={3} placeholder="请输入网站描述" />
          </Form.Item>
          <Form.Item name="contactEmail" label="联系邮箱">
            <Input placeholder="请输入联系邮箱" />
          </Form.Item>
          <Form.Item name="maintenanceMode" label="维护模式" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />}>
                保存配置
              </Button>
            </Space>
          </Form.Item>
        </Form>
      ),
    },
    {
      key: 'credits',
      label: '积分配置',
      children: (
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="defaultCredits" label="新用户默认积分">
            <Input type="number" />
          </Form.Item>
          <Form.Item name="dailyLoginCredits" label="每日登录奖励积分">
            <Input type="number" />
          </Form.Item>
          <Form.Item name="referralRewardCredits" label="推荐奖励积分">
            <Input type="number" />
          </Form.Item>
          <Form.Item name="frozenDays" label="冻结天数">
            <Input type="number" suffix="天" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />}>
              保存配置
            </Button>
          </Form.Item>
        </Form>
      ),
    },
    {
      key: 'ai',
      label: 'AI 配置',
      children: (
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="defaultModel" label="默认模型">
            <Input placeholder="请输入默认模型" />
          </Form.Item>
          <Form.Item name="maxConcurrentGenerations" label="最大并发生成数">
            <Input type="number" />
          </Form.Item>
          <Form.Item name="generationTimeout" label="生成超时时间">
            <Input type="number" suffix="秒" />
          </Form.Item>
          <Form.Item name="enableAIBackground" label="启用 AI 后台生成" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Button type="primary" htmlType="submit" loading={saving} icon={<SaveOutlined />}>
              保存配置
            </Button>
          </Form.Item>
        </Form>
      ),
    },
  ]

  return (
    <div>
      <div className="page-header">
        <h2>系统配置</h2>
        <p>配置系统基本参数和功能选项</p>
      </div>

      <Card>
        <Tabs items={tabItems} />
      </Card>
    </div>
  )
}

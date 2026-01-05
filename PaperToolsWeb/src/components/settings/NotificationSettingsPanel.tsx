import React from 'react';
import { Card, Form, Switch, Select, Button, Space, message, Divider } from 'antd';
import { SaveOutlined, BellOutlined } from '@ant-design/icons';

const { Option } = Select;

const NotificationSettingsPanel: React.FC = () => {
  const [form] = Form.useForm();

  const handleSave = async (values: any) => {
    try {
      localStorage.setItem('notification-settings', JSON.stringify(values));
      message.success('通知设置已保存');
    } catch (error) {
      message.error('保存失败：' + (error as Error).message);
    }
  };

  const defaultSettings = {
    taskCompletion: true,
    taskFailure: true,
    systemUpdates: false,
    emailNotifications: false,
    soundEnabled: true,
    notificationPosition: 'topRight',
    autoClose: true,
    autoCloseDelay: 4500,
  };

  return (
    <Card title="通知设置" size="small">
      <Form
        form={form}
        layout="vertical"
        initialValues={defaultSettings}
        onFinish={handleSave}
        className="max-w-2xl"
      >
        <div className="mb-4">
          <h4 className="text-base font-medium mb-3 flex items-center">
            <BellOutlined className="mr-2" />
            桌面通知
          </h4>
          
          <Form.Item
            name="taskCompletion"
            label="任务完成通知"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="taskFailure"
            label="任务失败通知"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="systemUpdates"
            label="系统更新通知"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </div>

        <Divider />

        <div className="mb-4">
          <h4 className="text-base font-medium mb-3">通知样式</h4>
          
          <Form.Item
            name="notificationPosition"
            label="通知位置"
          >
            <Select>
              <Option value="topLeft">左上角</Option>
              <Option value="topRight">右上角</Option>
              <Option value="bottomLeft">左下角</Option>
              <Option value="bottomRight">右下角</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="soundEnabled"
            label="声音提醒"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="autoClose"
            label="自动关闭"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="autoCloseDelay"
            label="自动关闭延迟（毫秒）"
          >
            <Select>
              <Option value={3000}>3秒</Option>
              <Option value={4500}>4.5秒</Option>
              <Option value={6000}>6秒</Option>
              <Option value={10000}>10秒</Option>
            </Select>
          </Form.Item>
        </div>

        <Divider />

        <div className="mb-4">
          <h4 className="text-base font-medium mb-3">邮件通知</h4>
          
          <Form.Item
            name="emailNotifications"
            label="启用邮件通知"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </div>

        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
              保存设置
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </Card>
  );
};

export default NotificationSettingsPanel;

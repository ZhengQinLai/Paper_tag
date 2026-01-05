import React from 'react';
import { Card, Form, Select, Switch, InputNumber, Button, Space, message } from 'antd';
import { SaveOutlined, ReloadOutlined } from '@ant-design/icons';
import { useUserStore } from '../../stores/userStore';
import type { UserPreferences } from '../../services/types';

const { Option } = Select;

const UserPreferencesPanel: React.FC = () => {
  const [form] = Form.useForm();
  const { preferences, updatePreferences } = useUserStore();

  const handleSave = async (values: UserPreferences) => {
    try {
      await updatePreferences(values);
      message.success('用户偏好设置已保存');
    } catch (error) {
      message.error('保存失败：' + (error as Error).message);
    }
  };

  const handleReset = () => {
    form.resetFields();
    message.info('已重置为默认设置');
  };

  return (
    <Card title="用户偏好设置" size="small">
      <Form
        form={form}
        layout="vertical"
        initialValues={preferences}
        onFinish={handleSave}
        className="max-w-2xl"
      >
        <Form.Item
          name="theme"
          label="主题模式"
          tooltip="选择应用的外观主题"
        >
          <Select>
            <Option value="light">浅色模式</Option>
            <Option value="dark">深色模式</Option>
            <Option value="auto">跟随系统</Option>
          </Select>
        </Form.Item>

        <Form.Item
          name="language"
          label="界面语言"
        >
          <Select>
            <Option value="zh-CN">简体中文</Option>
            <Option value="en-US">English</Option>
          </Select>
        </Form.Item>

        <Form.Item
          name="defaultView"
          label="默认视图模式"
          tooltip="任务列表的默认显示方式"
        >
          <Select>
            <Option value="grid">网格视图</Option>
            <Option value="list">列表视图</Option>
            <Option value="kanban">看板视图</Option>
          </Select>
        </Form.Item>

        <Form.Item
          name="autoRefresh"
          label="自动刷新"
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>

        <Form.Item
          name="refreshInterval"
          label="刷新间隔（秒）"
          tooltip="自动刷新的时间间隔"
        >
          <InputNumber
            min={10}
            max={300}
            step={10}
            style={{ width: '100%' }}
          />
        </Form.Item>

        <Card title="通知设置" size="small" className="mb-4">
          <Form.Item
            name={['notifications', 'taskCompletion']}
            label="任务完成通知"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name={['notifications', 'taskFailure']}
            label="任务失败通知"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name={['notifications', 'systemUpdates']}
            label="系统更新通知"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Card>

        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
              保存设置
            </Button>
            <Button onClick={handleReset} icon={<ReloadOutlined />}>
              重置默认
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </Card>
  );
};

export default UserPreferencesPanel;

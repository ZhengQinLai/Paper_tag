import React, { useState } from 'react';
import { Card, Form, Input, InputNumber, Button, Space, message, Alert } from 'antd';
import { SaveOutlined, ExperimentOutlined, ReloadOutlined } from '@ant-design/icons';
import { api } from '../../services/api';
import type { APIConfiguration } from '../../services/types';

const APIConfigurationPanel: React.FC = () => {
  const [form] = Form.useForm();
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const defaultConfig: APIConfiguration = {
    baseURL: 'http://localhost:8000',
    timeout: 30000,
    retryAttempts: 3,
    retryDelay: 1000,
    enableWebSocket: true,
    webSocketURL: 'ws://localhost:8000',
  };

  const handleSave = async (values: APIConfiguration) => {
    try {
      // 这里应该保存到本地存储或发送到后端
      localStorage.setItem('api-config', JSON.stringify(values));
      message.success('API配置已保存');
    } catch (error) {
      message.error('保存失败：' + (error as Error).message);
    }
  };

  const handleTest = async () => {
    try {
      setTesting(true);
      setTestResult(null);
      
      const values = form.getFieldsValue();
      
      // 测试API连接
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), values.timeout);
      
      const response = await fetch(`${values.baseURL}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (response.ok) {
        setTestResult({ success: true, message: 'API连接测试成功' });
      } else {
        setTestResult({ success: false, message: `连接失败: ${response.statusText}` });
      }
    } catch (error) {
      setTestResult({ success: false, message: `连接失败: ${(error as Error).message}` });
    } finally {
      setTesting(false);
    }
  };

  const handleReset = () => {
    form.setFieldsValue(defaultConfig);
    setTestResult(null);
    message.info('已重置为默认配置');
  };

  return (
    <Card title="API配置" size="small">
      <Form
        form={form}
        layout="vertical"
        initialValues={defaultConfig}
        onFinish={handleSave}
        className="max-w-2xl"
      >
        <Alert
          message="配置说明"
          description="修改API配置可能影响系统功能，请谨慎操作。建议在修改前先测试连接。"
          type="info"
          showIcon
          className="mb-4"
        />

        <Form.Item
          name="baseURL"
          label="API基础URL"
          rules={[
            { required: true, message: '请输入API基础URL' },
            { type: 'url', message: '请输入有效的URL' },
          ]}
        >
          <Input placeholder="http://localhost:8000" />
        </Form.Item>

        <Form.Item
          name="timeout"
          label="请求超时时间（毫秒）"
          rules={[{ required: true, message: '请输入超时时间' }]}
        >
          <InputNumber
            min={1000}
            max={120000}
            step={1000}
            style={{ width: '100%' }}
          />
        </Form.Item>

        <Form.Item
          name="retryAttempts"
          label="重试次数"
          rules={[{ required: true, message: '请输入重试次数' }]}
        >
          <InputNumber
            min={0}
            max={10}
            style={{ width: '100%' }}
          />
        </Form.Item>

        <Form.Item
          name="retryDelay"
          label="重试延迟（毫秒）"
          rules={[{ required: true, message: '请输入重试延迟' }]}
        >
          <InputNumber
            min={100}
            max={10000}
            step={100}
            style={{ width: '100%' }}
          />
        </Form.Item>

        <Form.Item
          name="webSocketURL"
          label="WebSocket URL"
          rules={[
            { required: true, message: '请输入WebSocket URL' },
          ]}
        >
          <Input placeholder="ws://localhost:8000" />
        </Form.Item>

        {testResult && (
          <Alert
            message={testResult.success ? '连接成功' : '连接失败'}
            description={testResult.message}
            type={testResult.success ? 'success' : 'error'}
            showIcon
            className="mb-4"
          />
        )}

        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
              保存配置
            </Button>
            <Button 
              onClick={handleTest} 
              loading={testing}
              icon={<ExperimentOutlined />}
            >
              测试连接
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

export default APIConfigurationPanel;

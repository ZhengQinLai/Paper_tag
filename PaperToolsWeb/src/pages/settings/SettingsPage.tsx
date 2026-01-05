import React, { useState } from 'react';
import { Tabs, Card } from 'antd';
import { 
  UserOutlined, 
  ApiOutlined, 
  BellOutlined, 
  DatabaseOutlined, 
  MonitorOutlined 
} from '@ant-design/icons';
import {
  UserPreferencesPanel,
  APIConfigurationPanel,
  NotificationSettingsPanel,
  DataManagementPanel,
  SystemMonitoringPanel
} from '../../components/settings';

const { TabPane } = Tabs;

const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('preferences');

  const tabItems = [
    {
      key: 'preferences',
      label: (
        <span>
          <UserOutlined />
          用户偏好
        </span>
      ),
      children: <UserPreferencesPanel />,
    },
    {
      key: 'api',
      label: (
        <span>
          <ApiOutlined />
          API 配置
        </span>
      ),
      children: <APIConfigurationPanel />,
    },
    {
      key: 'notifications',
      label: (
        <span>
          <BellOutlined />
          通知设置
        </span>
      ),
      children: <NotificationSettingsPanel />,
    },
    {
      key: 'data',
      label: (
        <span>
          <DatabaseOutlined />
          数据管理
        </span>
      ),
      children: <DataManagementPanel />,
    },
    {
      key: 'monitoring',
      label: (
        <span>
          <MonitorOutlined />
          系统监控
        </span>
      ),
      children: <SystemMonitoringPanel />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 页面头部 */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">系统设置</h1>
        <p className="text-gray-600 mt-1">配置系统参数和用户偏好</p>
      </div>

      {/* 设置选项卡 */}
      <Card>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          tabPosition="left"
          items={tabItems}
          className="min-h-96"
        />
      </Card>
    </div>
  );
};

export default SettingsPage;

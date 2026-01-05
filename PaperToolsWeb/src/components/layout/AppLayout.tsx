import React, { useEffect } from 'react';
import { Layout, Menu, Button, Badge, Dropdown, Avatar, Space } from 'antd';
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  DashboardOutlined,
  FileTextOutlined,
  BarChartOutlined,
  SettingOutlined,
  BellOutlined,
  UserOutlined,
  MoonOutlined,
  SunOutlined,
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useUserStore, useSidebarState, useNotifications, useUnreadCount, useTheme } from '../../stores/userStore';
import type { Notification } from '../../services/types';

const { Header, Sider, Content } = Layout;

const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const sidebarCollapsed = useSidebarState();
  const notifications = useNotifications() as Notification[];
  const unreadCount = useUnreadCount();
  const theme = useTheme();
  
  // 直接从 store 中获取 action，以确保函数引用的稳定性
  const toggleSidebar = useUserStore((state) => state.toggleSidebar);
  const toggleTheme = useUserStore((state) => state.toggleTheme);
  const markAllNotificationsAsRead = useUserStore((state) => state.markAllNotificationsAsRead);

  // 菜单项配置
  const menuItems = [
    {
      key: '/dashboard',
      icon: <DashboardOutlined />,
      label: '仪表板',
    },
    {
      key: '/tasks',
      icon: <FileTextOutlined />,
      label: '任务管理',
    },
    {
      key: '/analytics',
      icon: <BarChartOutlined />,
      label: '数据分析',
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: '系统设置',
    },
  ];

  // 通知下拉菜单
  const notificationMenu = {
    items: [
      {
        key: 'header',
        label: (
          <div className="flex justify-between items-center p-2 border-b">
            <span className="font-medium">通知</span>
            {unreadCount > 0 && (
              <Button 
                type="link" 
                size="small" 
                onClick={markAllNotificationsAsRead}
              >
                全部已读
              </Button>
            )}
          </div>
        ),
        disabled: true,
      },
      ...notifications.slice(0, 5).map((notification) => ({
        key: notification.id,
        label: (
          <div className={`p-2 ${!notification.read ? 'bg-blue-50' : ''}`}>
            <div className="font-medium text-sm">{notification.title}</div>
            <div className="text-xs text-gray-500 mt-1">{notification.message}</div>
            <div className="text-xs text-gray-400 mt-1">
              {new Date(notification.timestamp).toLocaleString()}
            </div>
          </div>
        ),
      })),
      {
        key: 'view-all',
        label: (
          <div className="text-center p-2 border-t">
            <Button type="link" size="small">
              查看全部通知
            </Button>
          </div>
        ),
      },
    ],
  };

  // 用户下拉菜单
  const userMenu = {
    items: [
      {
        key: 'profile',
        label: '个人资料',
        icon: <UserOutlined />,
      },
      {
        key: 'settings',
        label: '设置',
        icon: <SettingOutlined />,
        onClick: () => navigate('/settings'),
      },
      {
        key: 'theme',
        label: theme === 'dark' ? '浅色主题' : '深色主题',
        icon: theme === 'dark' ? <SunOutlined /> : <MoonOutlined />,
        onClick: toggleTheme,
      },
      {
        type: 'divider' as const,
      },
      {
        key: 'logout',
        label: '退出登录',
        danger: true,
      },
    ],
  };

  // 处理菜单点击
  const handleMenuClick = ({ key }: { key: string }) => {
    navigate(key);
  };

  // 获取当前选中的菜单项
  const selectedKeys = [location.pathname];

  // 键盘快捷键处理
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) {
        switch (event.key) {
          case 'b':
            event.preventDefault();
            toggleSidebar();
            break;
          case '1':
            event.preventDefault();
            navigate('/dashboard');
            break;
          case '2':
            event.preventDefault();
            navigate('/tasks');
            break;
          case '3':
            event.preventDefault();
            navigate('/analytics');
            break;
          case '4':
            event.preventDefault();
            navigate('/settings');
            break;
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [navigate, toggleSidebar]);

  return (
    <Layout className="min-h-screen">
      {/* 侧边栏 */}
      <Sider
        trigger={null}
        collapsible
        collapsed={sidebarCollapsed}
        className="shadow-lg"
        width={240}
        collapsedWidth={64}
      >
        {/* Logo */}
        <div className="h-16 flex items-center justify-center border-b border-gray-200">
          {sidebarCollapsed ? (
            <div className="w-8 h-8 bg-primary-500 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-lg">P</span>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-primary-500 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-lg">P</span>
              </div>
              <span className="text-xl font-bold text-gradient">PaperTools</span>
            </div>
          )}
        </div>

        {/* 菜单 */}
        <Menu
          mode="inline"
          selectedKeys={selectedKeys}
          items={menuItems}
          onClick={handleMenuClick}
          className="border-none"
        />
      </Sider>

      {/* 主要内容区域 */}
      <Layout>
        {/* 顶部导航栏 */}
        <Header className="bg-white shadow-sm px-4 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            {/* 侧边栏切换按钮 */}
            <Button
              type="text"
              icon={sidebarCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={toggleSidebar}
              className="text-lg"
            />

            {/* 面包屑导航 */}
            <div className="text-gray-600">
              {location.pathname === '/dashboard' && '仪表板'}
              {location.pathname === '/tasks' && '任务管理'}
              {location.pathname === '/analytics' && '数据分析'}
              {location.pathname === '/settings' && '系统设置'}
            </div>
          </div>

          {/* 右侧操作区 */}
          <Space size="middle">
            {/* 通知铃铛 */}
            <Dropdown menu={notificationMenu} trigger={['click']} placement="bottomRight">
              <Button type="text" className="relative">
                <Badge count={unreadCount} size="small">
                  <BellOutlined className="text-lg" />
                </Badge>
              </Button>
            </Dropdown>

            {/* 用户头像 */}
            <Dropdown menu={userMenu} trigger={['click']} placement="bottomRight">
              <Button type="text" className="flex items-center space-x-2">
                <Avatar size="small" icon={<UserOutlined />} />
                <span className="hidden md:inline">用户</span>
              </Button>
            </Dropdown>
          </Space>
        </Header>

        {/* 内容区域 */}
        <Content className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
          <div className="animate-fade-in">
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  );
};

export default AppLayout;

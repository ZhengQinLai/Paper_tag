import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, App as AntApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/dashboard/Dashboard';
import './index.css';

// 创建 React Query 客户端
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes (renamed from cacheTime)
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 1,
    },
  },
});

// Ant Design 主题配置
const theme = {
  token: {
    colorPrimary: '#0ea5e9',
    colorSuccess: '#10b981',
    colorWarning: '#f59e0b',
    colorError: '#ef4444',
    colorInfo: '#3b82f6',
    borderRadius: 8,
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  components: {
    Layout: {
      bodyBg: '#f8fafc',
      headerBg: '#ffffff',
      siderBg: '#ffffff',
    },
    Menu: {
      itemBg: 'transparent',
      itemSelectedBg: '#f1f5f9',
      itemHoverBg: '#f8fafc',
      itemSelectedColor: '#0ea5e9',
    },
    Card: {
      borderRadiusLG: 12,
      paddingLG: 24,
    },
    Button: {
      borderRadius: 8,
      controlHeight: 40,
    },
    Input: {
      borderRadius: 8,
      controlHeight: 40,
    },
    Table: {
      borderRadiusLG: 8,
    },
  },
};

// 懒加载页面组件
const TasksPage = React.lazy(() => import('./pages/tasks/TasksPage.tsx'));
const TaskDetailPage = React.lazy(() => import('./pages/task-detail/TaskDetailPage.tsx'));
const AnalyticsPage = React.lazy(() => import('./pages/analytics/AnalyticsPage.tsx'));
const SettingsPage = React.lazy(() => import('./pages/settings/SettingsPage.tsx'));

// 加载中组件
const LoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center h-64">
    <div className="loading-spinner"></div>
    <span className="ml-2 text-gray-600">加载中...</span>
  </div>
);

// 错误边界组件
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error?: Error }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
          <div className="text-left bg-white p-6 rounded-lg shadow-lg max-w-2xl w-full">
            <div className="flex items-center mb-4">
              <div className="text-4xl text-red-500 mr-4">⚠️</div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">应用程序遇到了意外错误</h1>
                <p className="text-gray-600">请尝试重新加载页面。</p>
              </div>
            </div>
            <div className="bg-red-50 p-4 rounded-md text-red-700 overflow-auto">
              <h2 className="font-bold mb-2">错误详情:</h2>
              <pre className="text-sm whitespace-pre-wrap">
                {this.state.error?.toString()}
              </pre>
              <h2 className="font-bold mt-4 mb-2">堆栈跟踪:</h2>
              <pre className="text-sm whitespace-pre-wrap">
                {this.state.error?.stack}
              </pre>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 w-full px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
            >
              重新加载页面
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const App: React.FC = () => {
  const [apiConnected, setApiConnected] = React.useState<boolean | null>(null);

  // 检查 API 连接状态
  React.useEffect(() => {
    const checkApiConnection = async () => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'}/health`, {
          method: 'GET',
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        setApiConnected(response.ok);
      } catch (error) {
        console.warn('API 连接检查失败:', error);
        setApiConnected(false);
      }
    };

    checkApiConnection();
  }, []);

  // API 连接检查中
  if (apiConnected === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="loading-spinner mb-4"></div>
          <h1 className="text-xl font-semibold text-gray-900 mb-2">正在连接服务器...</h1>
          <p className="text-gray-600">请稍候，正在检查后端服务连接状态</p>
        </div>
      </div>
    );
  }

  // API 连接失败
  if (!apiConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md mx-auto p-6">
          <div className="text-6xl text-orange-400 mb-4">⚠️</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">无法连接到后端服务</h1>
          <p className="text-gray-600 mb-4">
            请确保后端服务正在运行在 <code className="bg-gray-100 px-2 py-1 rounded text-sm">http://localhost:8000</code>
          </p>
          <div className="space-y-2 text-sm text-gray-500 mb-6">
            <p>• 检查后端服务是否已启动</p>
            <p>• 确认端口 8000 没有被其他程序占用</p>
            <p>• 检查防火墙设置</p>
          </div>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
          >
            重新检查连接
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ConfigProvider locale={zhCN} theme={theme}>
          <AntApp>
            <Router>
              <Routes>
                {/* 主应用路由 */}
                <Route path="/" element={<AppLayout />}>
                  {/* 默认重定向到仪表板 */}
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  
                  {/* 仪表板 */}
                  <Route path="dashboard" element={<Dashboard />} />
                  
                  {/* 任务管理 */}
                  <Route 
                    path="tasks" 
                    element={
                      <React.Suspense fallback={<LoadingFallback />}>
                        <TasksPage />
                      </React.Suspense>
                    } 
                  />
                  <Route 
                    path="task-detail/:taskId" 
                    element={
                      <React.Suspense fallback={<LoadingFallback />}>
                        <TaskDetailPage />
                      </React.Suspense>
                    } 
                  />
                  
                  {/* 数据分析 */}
                  <Route 
                    path="analytics" 
                    element={
                      <React.Suspense fallback={<LoadingFallback />}>
                        <AnalyticsPage />
                      </React.Suspense>
                    } 
                  />
                  
                  {/* 系统设置 */}
                  <Route 
                    path="settings" 
                    element={
                      <React.Suspense fallback={<LoadingFallback />}>
                        <SettingsPage />
                      </React.Suspense>
                    } 
                  />
                </Route>
                
                {/* 404 页面 */}
                <Route 
                  path="*" 
                  element={
                    <div className="min-h-screen flex items-center justify-center bg-gray-50">
                      <div className="text-center">
                        <div className="text-6xl text-gray-300 mb-4">404</div>
                        <h1 className="text-2xl font-bold text-gray-900 mb-2">页面未找到</h1>
                        <p className="text-gray-600 mb-4">您访问的页面不存在</p>
                        <button
                          onClick={() => window.location.href = '/'}
                          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                        >
                          返回首页
                        </button>
                      </div>
                    </div>
                  } 
                />
              </Routes>
            </Router>
          </AntApp>
        </ConfigProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;

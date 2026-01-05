import React, { useEffect, useRef } from 'react';
import { Row, Col, Card, Statistic, Button, Table, Tag, Progress, Space } from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTaskStore, useTaskStats, useTaskList } from '../../stores/taskStore';
import { useUserStore } from '../../stores/userStore';
import type { Task } from '../../services/types';

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const stats = useTaskStats();
  const tasks = useTaskList();
  
  // 直接从 store 中获取 action，以确保函数引用的稳定性
  const fetchTasks = useTaskStore((state) => state.fetchTasks);
  const createTask = useTaskStore((state) => state.createTask);
  const addNotification = useUserStore((state) => state.addNotification);

  const showSuccess = (title: string, message: string) => {
    addNotification({ type: 'success', title, message });
  };
  const showError = (title: string, message: string) => {
    addNotification({ type: 'error', title, message });
  };

  // 获取最近的任务
  const recentTasks = React.useMemo(() => tasks.slice(0, 5), [tasks]);

  // 计算成功率
  const successRate = stats.totalTasks > 0 
    ? Math.round((stats.completedTasks / stats.totalTasks) * 100) 
    : 0;

  // 使用 ref 来跟踪上次请求时间
  const lastFetchTime = useRef<number>(0);
  const FETCH_INTERVAL = 30000; // 30秒的最小请求间隔

  // 页面加载时获取任务数据（带缓存机制）
  useEffect(() => {
    const now = Date.now();
    const timeSinceLastFetch = now - lastFetchTime.current;
    
    // 如果距离上次请求超过30秒，或者是首次加载且没有数据，才发起请求
    if (timeSinceLastFetch > FETCH_INTERVAL || (tasks.length === 0 && lastFetchTime.current === 0)) {
      lastFetchTime.current = now;
      fetchTasks().catch((error) => {
        showError('加载失败', '无法加载任务数据');
      });
    }
  }, [fetchTasks, showError, tasks.length]); // 添加 tasks.length 依赖

  // 创建新任务
  const handleCreateTask = async () => {
    try {
      const title = prompt('请输入文章标题:');
      if (title) {
        await createTask(title);
        showSuccess('任务创建成功', `任务 "${title}" 已创建`);
      }
    } catch (error) {
      showError('创建失败', '无法创建新任务');
    }
  };

  // 刷新数据（强制刷新，忽略缓存）
  const handleRefresh = async () => {
    try {
      lastFetchTime.current = Date.now(); // 更新最后请求时间
      await fetchTasks(true); // 传入 true 强制刷新
      showSuccess('刷新成功', '数据已更新');
    } catch (error) {
      showError('刷新失败', '无法刷新数据');
    }
  };

  // 任务状态颜色映射
  const getStatusColor = (status: Task['status']) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'running':
        return 'processing';
      case 'failed':
        return 'error';
      case 'pending':
        return 'default';
      default:
        return 'default';
    }
  };

  // 任务状态文本映射
  const getStatusText = (status: Task['status']) => {
    switch (status) {
      case 'completed':
        return '已完成';
      case 'running':
        return '运行中';
      case 'failed':
        return '失败';
      case 'pending':
        return '等待中';
      default:
        return '未知';
    }
  };

  // 表格列配置
  const columns = [
    {
      title: '任务标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (text: string, record: Task) => (
        <Button 
          type="link" 
          onClick={() => navigate(`/tasks/${record.id}`)}
          className="p-0 h-auto"
        >
          {text}
        </Button>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: Task['status']) => (
        <Tag color={getStatusColor(status)}>
          {getStatusText(status)}
        </Tag>
      ),
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 120,
      render: (progress: Task['progress']) => {
        if (!progress) return '-';
        const percentage = Math.round((progress.downloaded / progress.total) * 100);
        return (
          <Progress 
            percent={percentage} 
            size="small" 
            status={percentage === 100 ? 'success' : 'active'}
          />
        );
      },
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 150,
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 页面标题和操作 */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">仪表板</h1>
          <p className="text-gray-600 mt-1">文献调研助理系统概览</p>
        </div>
        <Space>
          <Button 
            icon={<ReloadOutlined />} 
            onClick={handleRefresh}
          >
            刷新
          </Button>
          <Button 
            type="primary" 
            icon={<PlusOutlined />}
            onClick={handleCreateTask}
          >
            新建任务
          </Button>
        </Space>
      </div>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="card-hover">
            <Statistic
              title="总任务数"
              value={stats.totalTasks}
              prefix={<FileTextOutlined className="text-blue-500" />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="card-hover">
            <Statistic
              title="运行中"
              value={stats.runningTasks}
              prefix={<ClockCircleOutlined className="text-orange-500" />}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="card-hover">
            <Statistic
              title="已完成"
              value={stats.completedTasks}
              prefix={<CheckCircleOutlined className="text-green-500" />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="card-hover">
            <Statistic
              title="失败"
              value={stats.failedTasks}
              prefix={<ExclamationCircleOutlined className="text-red-500" />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 成功率和快速操作 */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card 
            title="系统性能" 
            className="card-hover"
            extra={<TrophyOutlined className="text-yellow-500" />}
          >
            <div className="space-y-4">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span>任务成功率</span>
                  <span className="font-medium">{successRate}%</span>
                </div>
                <Progress 
                  percent={successRate} 
                  strokeColor={{
                    '0%': '#108ee9',
                    '100%': '#87d068',
                  }}
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-500">
                    {stats.completedTasks}
                  </div>
                  <div className="text-sm text-gray-500">成功任务</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-500">
                    {stats.runningTasks}
                  </div>
                  <div className="text-sm text-gray-500">进行中</div>
                </div>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="快速操作" className="card-hover">
            <div className="space-y-3">
              <Button 
                block 
                size="large" 
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleCreateTask}
              >
                创建新任务
              </Button>
              <Button 
                block 
                size="large"
                onClick={() => navigate('/tasks')}
              >
                查看所有任务
              </Button>
              <Button 
                block 
                size="large"
                onClick={() => navigate('/analytics')}
              >
                数据分析
              </Button>
            </div>
          </Card>
        </Col>
      </Row>

      {/* 最近任务 */}
      <Card 
        title="最近任务" 
        className="card-hover"
        extra={
          <Button 
            type="link" 
            onClick={() => navigate('/tasks')}
          >
            查看全部
          </Button>
        }
      >
        <Table
          dataSource={recentTasks}
          columns={columns}
          rowKey="id"
          pagination={false}
          size="small"
          locale={{
            emptyText: (
              <div className="py-8 text-center">
                <FileTextOutlined className="text-4xl text-gray-300 mb-4" />
                <p className="text-gray-500">暂无任务</p>
                <Button 
                  type="primary" 
                  icon={<PlusOutlined />}
                  onClick={handleCreateTask}
                  className="mt-2"
                >
                  创建第一个任务
                </Button>
              </div>
            ),
          }}
        />
      </Card>
    </div>
  );
};

export default Dashboard;

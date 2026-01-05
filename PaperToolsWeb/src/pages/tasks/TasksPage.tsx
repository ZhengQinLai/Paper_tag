import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Card, Button, Space, Row, Col, Statistic, message } from 'antd';
import { 
  PlusOutlined, 
  ReloadOutlined,
  FilterOutlined,
  ExportOutlined
} from '@ant-design/icons';
import { TaskList, CreateTaskModal } from '../../components/tasks';
import { SearchInput, FilterPanel, LoadingSpinner } from '../../components/ui';
import { useTaskStore, useTaskList, useTaskStats, useTaskLoading, useTaskFilters } from '../../stores/taskStore';
import type { Task, TaskFilters } from '../../services/types';
import { useNavigate } from 'react-router-dom';

const TasksPage: React.FC = () => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  
  // Store hooks
  const tasks = useTaskList();
  const stats = useTaskStats();
  const loading = useTaskLoading();
  const filters = useTaskFilters();
  const { fetchTasks, setFilters, searchTasks } = useTaskStore();

  // 使用 ref 来跟踪上次请求时间
  const lastFetchTime = useRef<number>(0);
  const FETCH_INTERVAL = 30000; // 30秒的最小请求间隔

  // 初始化加载任务（带缓存机制）
  useEffect(() => {
    const now = Date.now();
    const timeSinceLastFetch = now - lastFetchTime.current;
    
    // 如果距离上次请求超过30秒，或者是首次加载且没有数据，才发起请求
    if (timeSinceLastFetch > FETCH_INTERVAL || (tasks.length === 0 && lastFetchTime.current === 0)) {
      lastFetchTime.current = now;
      fetchTasks();
    }
  }, [fetchTasks, tasks.length]);

  // 筛选任务
  const filteredTasks = useMemo(() => {
    let result = [...tasks];

    // 状态筛选
    if (filters.status.length > 0) {
      result = result.filter(task => filters.status.includes(task.status));
    }

    // 搜索筛选
    if (filters.searchQuery) {
      const query = filters.searchQuery.toLowerCase();
      result = result.filter(task => 
        task.title.toLowerCase().includes(query) ||
        task.message.toLowerCase().includes(query)
      );
    }

    // 日期范围筛选
    if (filters.dateRange) {
      const [startDate, endDate] = filters.dateRange;
      result = result.filter(task => {
        const taskDate = new Date(task.created_at);
        return taskDate >= startDate && taskDate <= endDate;
      });
    }

    // 标签筛选
    if (filters.tags.length > 0) {
      result = result.filter(task => {
        const taskTags = task.tag_sessions.flatMap(session => 
          session.tags.map(tag => tag.tag)
        );
        return filters.tags.some(tag => taskTags.includes(tag));
      });
    }

    return result;
  }, [tasks, filters]);

  // 获取所有可用标签
  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    tasks.forEach(task => {
      task.tag_sessions.forEach(session => {
        session.tags.forEach(tag => {
          tagSet.add(tag.tag);
        });
      });
    });
    return Array.from(tagSet);
  }, [tasks]);

  const handleSearch = (query: string) => {
    setFilters({ searchQuery: query });
  };

  const handleFiltersChange = (newFilters: Partial<TaskFilters>) => {
    setFilters(newFilters);
  };

  const handleClearFilters = () => {
    setFilters({
      status: [],
      dateRange: null,
      tags: [],
      searchQuery: '',
    });
  };

  const handleTaskView = (task: Task) => {
    navigate(`/task-detail/${task.id}`);
  };

  const handleRefreshAll = async () => {
    try {
      lastFetchTime.current = Date.now(); // 更新最后请求时间
      await fetchTasks(true); // 强制刷新
      message.success('任务列表已刷新');
    } catch (error) {
      message.error('刷新失败：' + (error as Error).message);
    }
  };

  const handleExport = () => {
    // TODO: 实现导出功能
    message.info('导出功能开发中...');
  };

  return (
    <div className="space-y-6">
      {/* 页面头部 */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">任务管理</h1>
          <p className="text-gray-600 mt-1">管理和监控所有文献处理任务</p>
        </div>
        
        <Space>
          <Button 
            icon={<FilterOutlined />}
            onClick={() => setShowFilters(!showFilters)}
            type={showFilters ? 'primary' : 'default'}
          >
            筛选
          </Button>
          <Button 
            icon={<ExportOutlined />}
            onClick={handleExport}
          >
            导出
          </Button>
          <Button 
            icon={<ReloadOutlined />}
            onClick={handleRefreshAll}
            loading={loading}
          >
            刷新
          </Button>
          <Button 
            type="primary" 
            icon={<PlusOutlined />}
            onClick={() => setShowCreateModal(true)}
          >
            创建任务
          </Button>
        </Space>
      </div>

      {/* 统计概览 */}
      <Row gutter={16}>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title="总任务数"
              value={stats.totalTasks}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title="运行中"
              value={stats.runningTasks}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title="已完成"
              value={stats.completedTasks}
              valueStyle={{ color: '#13c2c2' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={6}>
          <Card size="small">
            <Statistic
              title="失败"
              value={stats.failedTasks}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 搜索和筛选 */}
      <Card size="small">
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <SearchInput
              placeholder="搜索任务标题或描述..."
              onSearch={handleSearch}
              defaultValue={filters.searchQuery}
            />
            
            <div className="text-sm text-gray-500">
              显示 {filteredTasks.length} / {tasks.length} 个任务
            </div>
          </div>

          {showFilters && (
            <FilterPanel
              filters={filters}
              onFiltersChange={handleFiltersChange}
              onClearFilters={handleClearFilters}
              availableTags={availableTags}
            />
          )}
        </div>
      </Card>

      {/* 任务列表 */}
      <Card>
        <TaskList
          tasks={filteredTasks}
          loading={loading}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onTaskView={handleTaskView}
          onCreateTask={() => setShowCreateModal(true)}
        />
      </Card>

      {/* 创建任务模态框 */}
      <CreateTaskModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
      />
    </div>
  );
};

export default TasksPage;

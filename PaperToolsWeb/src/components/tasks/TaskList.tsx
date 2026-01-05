import React from 'react';
import { Row, Col, Table, Button, Space, Checkbox, Dropdown, message } from 'antd';
import { 
  AppstoreOutlined, 
  BarsOutlined, 
  DeleteOutlined,
  ReloadOutlined,
  MoreOutlined
} from '@ant-design/icons';
import TaskCard from './TaskCard';
import { EmptyState, LoadingSpinner, StatusBadge, ProgressBar, ConfirmModal, TaskTaggingProgress } from '../ui';
import type { Task } from '../../services/types';
import { useTaskStore } from '../../stores/taskStore';
import { format } from 'date-fns';

interface TaskListProps {
  tasks: Task[];
  loading?: boolean;
  viewMode?: 'grid' | 'list';
  onViewModeChange?: (mode: 'grid' | 'list') => void;
  onTaskView?: (task: Task) => void;
  onCreateTask?: () => void;
}

const TaskList: React.FC<TaskListProps> = ({
  tasks,
  loading = false,
  viewMode = 'grid',
  onViewModeChange,
  onTaskView,
  onCreateTask,
}) => {
  const { 
    selectedTasks, 
    toggleTaskSelection, 
    setSelectedTasks, 
    clearSelection,
    deleteTask,
    batchDeleteTasks,
    refreshTaskStatus 
  } = useTaskStore();

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedTasks(tasks.map(task => task.id));
    } else {
      clearSelection();
    }
  };

  const handleTaskSelect = (task: Task) => {
    toggleTaskSelection(task.id);
  };

  const handleDeleteTask = (task: Task) => {
    ConfirmModal.confirm({
      title: '确认删除任务',
      content: `您确定要删除任务"${task.title}"吗？此操作不可撤销。`,
      onConfirm: async () => {
        try {
          await deleteTask(task.id);
          message.success('任务删除成功');
        } catch (error) {
          message.error('删除失败：' + (error as Error).message);
        }
      },
    });
  };

  const handleBatchDelete = () => {
    if (selectedTasks.length === 0) {
      message.warning('请先选择要删除的任务');
      return;
    }

    ConfirmModal.confirm({
      title: '批量删除任务',
      content: `您确定要删除选中的 ${selectedTasks.length} 个任务吗？此操作不可撤销。`,
      onConfirm: async () => {
        try {
          await batchDeleteTasks(selectedTasks);
          message.success(`成功删除 ${selectedTasks.length} 个任务`);
        } catch (error) {
          message.error('批量删除失败：' + (error as Error).message);
        }
      },
    });
  };

  const handleRefreshTask = async (task: Task) => {
    try {
      await refreshTaskStatus(task.id);
      message.success('状态刷新成功');
    } catch (error) {
      message.error('刷新失败：' + (error as Error).message);
    }
  };

  const batchActions = [
    {
      key: 'delete',
      label: '批量删除',
      icon: <DeleteOutlined />,
      danger: true,
      onClick: handleBatchDelete,
    },
    {
      key: 'refresh',
      label: '批量刷新',
      icon: <ReloadOutlined />,
      onClick: () => {
        selectedTasks.forEach(taskId => {
          const task = tasks.find(t => t.id === taskId);
          if (task) refreshTaskStatus(task.id);
        });
      },
    },
  ];

  const columns = [
    {
      title: (
        <Checkbox
          checked={selectedTasks.length === tasks.length && tasks.length > 0}
          indeterminate={selectedTasks.length > 0 && selectedTasks.length < tasks.length}
          onChange={(e) => handleSelectAll(e.target.checked)}
        />
      ),
      dataIndex: 'select',
      width: 50,
      render: (_: any, task: Task) => (
        <Checkbox
          checked={selectedTasks.includes(task.id)}
          onChange={() => handleTaskSelect(task)}
        />
      ),
    },
    {
      title: '任务标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (title: string, task: Task) => (
        <Button 
          type="link" 
          onClick={() => onTaskView?.(task)}
          className="p-0 h-auto text-left"
        >
          {title}
        </Button>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: Task['status']) => <StatusBadge status={status} />,
    },
    {
      title: '下载进度',
      dataIndex: 'progress',
      key: 'progress',
      width: 150,
      render: (progress: Task['progress'], task: Task) => {
        if (!progress) return '-';
        const statusMap = {
          completed: 'success' as const,
          failed: 'exception' as const,
          running: 'active' as const,
          pending: 'normal' as const,
        };
        return (
          <ProgressBar 
            progress={progress} 
            status={statusMap[task.status]}
            size="small"
            showInfo={false}
          />
        );
      },
    },
    {
      title: '标注进度',
      dataIndex: 'id',
      key: 'tagging_progress',
      width: 250,
      render: (taskId: string) => (
        <TaskTaggingProgress 
          taskId={taskId} 
          showDetails={false}
        />
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 120,
      render: (date: string) => format(new Date(date), 'MM-dd HH:mm'),
    },
    {
      title: '标签会话',
      dataIndex: 'tag_sessions',
      key: 'tag_sessions',
      width: 80,
      render: (sessions: Task['tag_sessions']) => sessions.length,
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      render: (_: any, task: Task) => (
        <Space>
          <Button 
            type="text" 
            size="small" 
            icon={<ReloadOutlined />}
            onClick={() => handleRefreshTask(task)}
          />
          <Button 
            type="text" 
            size="small" 
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDeleteTask(task)}
          />
        </Space>
      ),
    },
  ];

  if (loading) {
    return <LoadingSpinner tip="加载任务列表..." />;
  }

  if (tasks.length === 0) {
    return (
      <EmptyState
        title="暂无任务"
        description="还没有创建任何文献处理任务"
        actionText="创建第一个任务"
        onAction={onCreateTask}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* 工具栏 */}
      <div className="flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <span className="text-sm text-gray-600">
            共 {tasks.length} 个任务
            {selectedTasks.length > 0 && (
              <span className="ml-2 text-blue-600">
                已选择 {selectedTasks.length} 个
              </span>
            )}
          </span>
          
          {selectedTasks.length > 0 && (
            <Dropdown
              menu={{ items: batchActions }}
              trigger={['click']}
            >
              <Button size="small" icon={<MoreOutlined />}>
                批量操作
              </Button>
            </Dropdown>
          )}
        </div>

        <Space>
          <Button.Group>
            <Button
              type={viewMode === 'grid' ? 'primary' : 'default'}
              icon={<AppstoreOutlined />}
              onClick={() => onViewModeChange?.('grid')}
            />
            <Button
              type={viewMode === 'list' ? 'primary' : 'default'}
              icon={<BarsOutlined />}
              onClick={() => onViewModeChange?.('list')}
            />
          </Button.Group>
        </Space>
      </div>

      {/* 任务列表 */}
      {viewMode === 'grid' ? (
        <Row gutter={[16, 16]}>
          {tasks.map((task) => (
            <Col key={task.id} xs={24} sm={12} lg={8} xl={6}>
              <TaskCard
                task={task}
                selected={selectedTasks.includes(task.id)}
                onSelect={handleTaskSelect}
                onView={onTaskView}
                onDelete={handleDeleteTask}
                onRefresh={handleRefreshTask}
              />
            </Col>
          ))}
        </Row>
      ) : (
        <Table
          dataSource={tasks}
          columns={columns}
          rowKey="id"
          pagination={{
            pageSize: 20,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total, range) => 
              `第 ${range[0]}-${range[1]} 条，共 ${total} 条`,
          }}
          size="small"
        />
      )}
    </div>
  );
};

export default TaskList;

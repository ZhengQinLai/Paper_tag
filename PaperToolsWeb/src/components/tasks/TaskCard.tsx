import React from 'react';
import { Card, Space, Button, Dropdown, Typography, Tooltip } from 'antd';
import { 
  EyeOutlined, 
  DeleteOutlined, 
  MoreOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import { StatusBadge, ProgressBar, TaskTaggingProgress } from '../ui';
import type { Task } from '../../services/types';
import { format } from 'date-fns';

const { Text, Paragraph } = Typography;

interface TaskCardProps {
  task: Task;
  onView?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onRefresh?: (task: Task) => void;
  onSelect?: (task: Task, selected: boolean) => void;
  selected?: boolean;
  showActions?: boolean;
}

const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onView,
  onDelete,
  onRefresh,
  onSelect,
  selected = false,
  showActions = true,
}) => {
  const menuItems = [
    {
      key: 'view',
      label: '查看详情',
      icon: <EyeOutlined />,
      onClick: () => onView?.(task),
    },
    {
      key: 'refresh',
      label: '刷新状态',
      icon: <ReloadOutlined />,
      onClick: () => onRefresh?.(task),
    },
    {
      type: 'divider' as const,
    },
    {
      key: 'delete',
      label: '删除任务',
      icon: <DeleteOutlined />,
      danger: true,
      onClick: () => onDelete?.(task),
    },
  ];

  const getStatusProgress = () => {
    if (task.status === 'completed') return 'success';
    if (task.status === 'failed') return 'exception';
    if (task.status === 'running') return 'active';
    return 'normal';
  };

  return (
    <Card
      className={`transition-all duration-200 hover:shadow-md ${
        selected ? 'ring-2 ring-blue-500' : ''
      }`}
      size="small"
      title={
        <div className="flex items-center justify-between">
          <Tooltip title={task.title}>
            <Text strong className="truncate max-w-xs">
              {task.title}
            </Text>
          </Tooltip>
          <StatusBadge status={task.status} size="small" />
        </div>
      }
      extra={
        showActions && (
          <Space>
            <Button
              type="text"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => onView?.(task)}
            />
            <Dropdown
              menu={{ items: menuItems }}
              trigger={['click']}
              placement="bottomRight"
            >
              <Button type="text" size="small" icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        )
      }
      onClick={() => onSelect?.(task, !selected)}
    >
      <Space direction="vertical" className="w-full" size="small">
        {/* 任务消息 */}
        <Paragraph 
          className="text-sm text-gray-600 mb-2" 
          ellipsis={{ rows: 2, tooltip: task.message }}
        >
          {task.message}
        </Paragraph>

        {/* 下载进度条 */}
        {task.progress && (
          <div>
            <Text className="text-xs text-gray-500 mb-1">下载进度</Text>
            <ProgressBar 
              progress={task.progress}
              status={getStatusProgress()}
              size="small"
            />
          </div>
        )}

        {/* 标注进度 */}
        <div>
          <TaskTaggingProgress 
            taskId={task.id} 
            showDetails={false}
          />
        </div>

        {/* 错误信息 */}
        {task.error_info && (
          <Text type="danger" className="text-xs">
            错误: {task.error_info}
          </Text>
        )}

        {/* 时间信息 */}
        <div className="flex justify-between text-xs text-gray-400">
          <span>创建: {format(new Date(task.created_at), 'MM-dd HH:mm')}</span>
          <span>更新: {format(new Date(task.updated_at), 'MM-dd HH:mm')}</span>
        </div>

        {/* 标签和会话信息 */}
        <div className="flex justify-between text-xs text-gray-500">
          <span>标签会话: {task.tag_sessions.length}</span>
          <span>批量标注: {task.batch_tagging_sessions.length}</span>
        </div>
      </Space>
    </Card>
  );
};

export default TaskCard;

import React from 'react';
import { Card, Descriptions, Tag, Space, Button, Tooltip } from 'antd';
import { 
  CalendarOutlined, 
  ClockCircleOutlined, 
  FileTextOutlined,
  ReloadOutlined,
  DeleteOutlined
} from '@ant-design/icons';
import { StatusBadge } from '../ui';
import type { Task } from '../../services/types';

interface TaskOverviewProps {
  task: Task;
  onRefresh?: () => void;
  onDelete?: () => void;
}

const TaskOverview: React.FC<TaskOverviewProps> = ({
  task,
  onRefresh,
  onDelete
}) => {
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('zh-CN');
  };

  const getProgressPercentage = () => {
    if (!task.progress) return 0;
    return task.progress.total > 0 
      ? Math.round((task.progress.downloaded / task.progress.total) * 100)
      : 0;
  };

  return (
    <Card 
      title="任务概览" 
      size="small"
      extra={
        <Space>
          <Tooltip title="刷新任务状态">
            <Button 
              type="text" 
              icon={<ReloadOutlined />} 
              onClick={onRefresh}
              size="small"
            />
          </Tooltip>
          <Tooltip title="删除任务">
            <Button 
              type="text" 
              danger 
              icon={<DeleteOutlined />} 
              onClick={onDelete}
              size="small"
            />
          </Tooltip>
        </Space>
      }
    >
      <Descriptions column={1} size="small">
        <Descriptions.Item label="任务ID">
          <code className="bg-gray-100 px-2 py-1 rounded text-sm">
            {task.id}
          </code>
        </Descriptions.Item>
        
        <Descriptions.Item label="文章标题">
          <div className="flex items-center space-x-2">
            <FileTextOutlined className="text-gray-400" />
            <span className="font-medium">{task.title}</span>
          </div>
        </Descriptions.Item>
        
        <Descriptions.Item label="状态">
          <StatusBadge status={task.status} />
        </Descriptions.Item>
        
        {task.progress && (
          <Descriptions.Item label="进度">
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span>已下载: {task.progress.downloaded}</span>
                <span>总数: {task.progress.total}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${getProgressPercentage()}%` }}
                />
              </div>
              <div className="text-xs text-gray-500 text-right">
                {getProgressPercentage()}%
              </div>
            </div>
          </Descriptions.Item>
        )}
        
        <Descriptions.Item label="消息">
          <div className="text-sm text-gray-600">
            {task.message || '无消息'}
          </div>
        </Descriptions.Item>
        
        {task.error_info && (
          <Descriptions.Item label="错误信息">
            <div className="text-sm text-red-600 bg-red-50 p-2 rounded">
              {task.error_info}
            </div>
          </Descriptions.Item>
        )}
        
        <Descriptions.Item label="创建时间">
          <div className="flex items-center space-x-2 text-sm text-gray-500">
            <CalendarOutlined />
            <span>{formatDate(task.created_at)}</span>
          </div>
        </Descriptions.Item>
        
        <Descriptions.Item label="更新时间">
          <div className="flex items-center space-x-2 text-sm text-gray-500">
            <ClockCircleOutlined />
            <span>{formatDate(task.updated_at)}</span>
          </div>
        </Descriptions.Item>
        
        <Descriptions.Item label="标签会话">
          <Tag color="blue">{task.tag_sessions.length} 个会话</Tag>
        </Descriptions.Item>
        
        <Descriptions.Item label="批量标注">
          <Tag color="green">{task.batch_tagging_sessions.length} 个任务</Tag>
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );
};

export default TaskOverview;

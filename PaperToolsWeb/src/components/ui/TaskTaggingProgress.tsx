import React, { useEffect, useState } from 'react';
import { Card, Space, Typography, Empty, Spin, Alert } from 'antd';
import { TagsOutlined } from '@ant-design/icons';
import { fetchAllTaggingProgress } from '../../utils/taggingProgress';
import type { TaggingProgress } from '../../utils/taggingProgress';
import TaggingProgressBar from './TaggingProgressBar';

const { Title, Text } = Typography;

interface TaskTaggingProgressProps {
  taskId: string;
  showDetails?: boolean;
  className?: string;
}

const TaskTaggingProgress: React.FC<TaskTaggingProgressProps> = ({
  taskId,
  showDetails = false,
  className = '',
}) => {
  const [progressList, setProgressList] = useState<TaggingProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 获取所有标注进度
  const fetchProgress = async () => {
    try {
      setLoading(true);
      setError(null);
      const allProgress = await fetchAllTaggingProgress(taskId);
      setProgressList(allProgress);
    } catch (err) {
      setError('获取标注进度失败');
      console.error('Failed to fetch all tagging progress:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProgress();
  }, [taskId]);

  // 定期刷新进度（如果有运行中的会话）
  useEffect(() => {
    const hasRunningSession = progressList.some(p => p.status === 'running');
    if (hasRunningSession) {
      const interval = setInterval(fetchProgress, 15000); // 每15秒刷新
      return () => clearInterval(interval);
    }
  }, [progressList]);

  if (loading) {
    return (
      <div className={`flex items-center justify-center p-4 ${className}`}>
        <Spin size="small" />
        <Text type="secondary" className="ml-2">加载标注进度...</Text>
      </div>
    );
  }

  if (error) {
    return (
      <Alert
        message="加载失败"
        description={error}
        type="error"
        showIcon
        className={className}
      />
    );
  }

  if (progressList.length === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="暂无标注会话"
        className={className}
      />
    );
  }

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex items-center space-x-2">
        <TagsOutlined className="text-blue-500" />
        <Title level={5} className="m-0">标注进度</Title>
        <Text type="secondary">({progressList.length} 个会话)</Text>
      </div>
      
      <div className="space-y-2">
        {progressList.map((progress) => (
          <TaggingProgressBar
            key={progress.sessionId}
            taskId={taskId}
            sessionId={progress.sessionId}
            showDetails={showDetails}
            size="small"
          />
        ))}
      </div>
    </div>
  );
};

export default TaskTaggingProgress;

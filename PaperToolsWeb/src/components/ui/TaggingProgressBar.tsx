import React, { useEffect, useState } from 'react';
import { Progress, Tooltip, Space, Tag, Collapse, Typography } from 'antd';
import { 
  TagsOutlined, 
  ClockCircleOutlined, 
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  LoadingOutlined 
} from '@ant-design/icons';
import { getCachedTaggingProgress } from '../../utils/taggingProgress';
import type { TaggingProgress } from '../../utils/taggingProgress';

const { Text } = Typography;
const { Panel } = Collapse;

interface TaggingProgressBarProps {
  taskId: string;
  sessionId: number;
  showDetails?: boolean;
  size?: 'small' | 'default';
  className?: string;
}

const TaggingProgressBar: React.FC<TaggingProgressBarProps> = ({
  taskId,
  sessionId,
  showDetails = false,
  size = 'default',
  className = '',
}) => {
  const [progress, setProgress] = useState<TaggingProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 获取进度数据
  const fetchProgress = async () => {
    try {
      setLoading(true);
      setError(null);
      const progressData = await getCachedTaggingProgress(taskId, sessionId);
      setProgress(progressData);
    } catch (err) {
      setError('获取标注进度失败');
      console.error('Failed to fetch tagging progress:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProgress();
  }, [taskId, sessionId]);

  // 定期刷新进度（仅在运行中时）
  useEffect(() => {
    if (progress?.status === 'running') {
      const interval = setInterval(fetchProgress, 10000); // 每10秒刷新
      return () => clearInterval(interval);
    }
  }, [progress?.status]);

  // 获取状态图标
  const getStatusIcon = (status: TaggingProgress['status']) => {
    switch (status) {
      case 'running':
        return <LoadingOutlined className="text-blue-500" />;
      case 'completed':
        return <CheckCircleOutlined className="text-green-500" />;
      case 'failed':
        return <ExclamationCircleOutlined className="text-red-500" />;
      case 'not_started':
        return <ClockCircleOutlined className="text-gray-400" />;
      default:
        return <ClockCircleOutlined className="text-gray-400" />;
    }
  };

  // 获取状态文本
  const getStatusText = (status: TaggingProgress['status']) => {
    switch (status) {
      case 'running':
        return '标注中';
      case 'completed':
        return '已完成';
      case 'failed':
        return '失败';
      case 'not_started':
        return '未开始';
      default:
        return '未知';
    }
  };

  // 获取进度条状态
  const getProgressStatus = (status: TaggingProgress['status']) => {
    switch (status) {
      case 'running':
        return 'active';
      case 'completed':
        return 'success';
      case 'failed':
        return 'exception';
      default:
        return 'normal';
    }
  };

  if (loading) {
    return (
      <div className={`flex items-center space-x-2 ${className}`}>
        <LoadingOutlined />
        <Text type="secondary">加载标注进度...</Text>
      </div>
    );
  }

  if (error || !progress) {
    return (
      <div className={`flex items-center space-x-2 ${className}`}>
        <ExclamationCircleOutlined className="text-red-500" />
        <Text type="danger">{error || '无标注数据'}</Text>
      </div>
    );
  }

  const progressTooltip = (
    <div>
      <div>会话 {progress.sessionId}</div>
      <div>状态: {getStatusText(progress.status)}</div>
      <div>进度: {progress.processedArticles}/{progress.totalArticles}</div>
      {progress.startedAt && (
        <div>开始时间: {new Date(progress.startedAt).toLocaleString()}</div>
      )}
      {progress.completedAt && (
        <div>完成时间: {new Date(progress.completedAt).toLocaleString()}</div>
      )}
    </div>
  );

  return (
    <div className={`space-y-2 ${className}`}>
      {/* 基础进度条 */}
      <div className="flex items-center space-x-2">
        <Tooltip title={progressTooltip}>
          <Space size="small">
            {getStatusIcon(progress.status)}
            <Text strong>会话 {progress.sessionId}</Text>
            <Tag color={progress.status === 'completed' ? 'green' : progress.status === 'running' ? 'blue' : 'default'}>
              {getStatusText(progress.status)}
            </Tag>
          </Space>
        </Tooltip>
        
        <div className="flex-1">
          <Progress
            percent={progress.percentage}
            size={size}
            status={getProgressStatus(progress.status)}
            format={(percent) => `${progress.processedArticles}/${progress.totalArticles}`}
          />
        </div>
      </div>

      {/* 详细信息 */}
      {showDetails && progress.tagsUsed.length > 0 && (
        <Collapse size="small" ghost>
          <Panel 
            header={
              <Space>
                <TagsOutlined />
                <Text type="secondary">使用的标签 ({progress.tagsUsed.length})</Text>
              </Space>
            } 
            key="tags"
          >
            <div className="space-y-2">
              {progress.tagsUsed.map((tag, index) => (
                <div key={index} className="border-l-2 border-blue-200 pl-3">
                  <div className="font-medium text-blue-600">{tag.tag}</div>
                  <div className="text-sm text-gray-600">{tag.explanation}</div>
                </div>
              ))}
            </div>
          </Panel>
        </Collapse>
      )}
    </div>
  );
};

export default TaggingProgressBar;

import React from 'react';
import { Badge, Tag } from 'antd';
import { 
  ClockCircleOutlined, 
  LoadingOutlined, 
  CheckCircleOutlined, 
  CloseCircleOutlined 
} from '@ant-design/icons';
import type { TaskStatus } from '../../services/types';

interface StatusBadgeProps {
  status: TaskStatus['status'];
  showIcon?: boolean;
  size?: 'small' | 'default';
}

const StatusBadge: React.FC<StatusBadgeProps> = ({ 
  status, 
  showIcon = true, 
  size = 'default' 
}) => {
  const getStatusConfig = (status: TaskStatus['status']) => {
    switch (status) {
      case 'pending':
        return {
          color: 'orange',
          text: '等待中',
          icon: <ClockCircleOutlined />,
        };
      case 'running':
        return {
          color: 'blue',
          text: '运行中',
          icon: <LoadingOutlined spin />,
        };
      case 'completed':
        return {
          color: 'green',
          text: '已完成',
          icon: <CheckCircleOutlined />,
        };
      case 'failed':
        return {
          color: 'red',
          text: '失败',
          icon: <CloseCircleOutlined />,
        };
      default:
        return {
          color: 'default',
          text: '未知',
          icon: <ClockCircleOutlined />,
        };
    }
  };

  const config = getStatusConfig(status);

  return (
    <Tag 
      color={config.color} 
      icon={showIcon ? config.icon : undefined}
      className={size === 'small' ? 'text-xs' : ''}
    >
      {config.text}
    </Tag>
  );
};

export default StatusBadge;

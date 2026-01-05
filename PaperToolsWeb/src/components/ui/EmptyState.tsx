import React from 'react';
import { Empty, Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

interface EmptyStateProps {
  title?: string;
  description?: string;
  image?: React.ReactNode;
  actionText?: string;
  onAction?: () => void;
  showAction?: boolean;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  title = '暂无数据',
  description = '当前没有任何内容',
  image,
  actionText = '创建新项目',
  onAction,
  showAction = true,
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <Empty
        image={image || Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <div className="text-center">
            <div className="text-lg font-medium text-gray-900 mb-2">{title}</div>
            <div className="text-gray-500">{description}</div>
          </div>
        }
      />
      {showAction && onAction && (
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={onAction}
          className="mt-4"
        >
          {actionText}
        </Button>
      )}
    </div>
  );
};

export default EmptyState;

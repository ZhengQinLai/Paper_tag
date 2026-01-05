import React from 'react';
import { Progress } from 'antd';
import type { ProgressData } from '../../services/types';

interface ProgressBarProps {
  progress?: ProgressData;
  showInfo?: boolean;
  size?: 'small' | 'default';
  status?: 'normal' | 'exception' | 'active' | 'success';
}

const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  showInfo = true,
  size = 'default',
  status = 'normal',
}) => {
  if (!progress) {
    return null;
  }

  const percentage = progress.total > 0 
    ? Math.round((progress.downloaded / progress.total) * 100)
    : 0;

  const formatInfo = () => {
    if (!showInfo) return false;
    return `${progress.downloaded}/${progress.total}`;
  };

  return (
    <div className="w-full">
      <Progress
        percent={percentage}
        status={status}
        size={size}
        format={formatInfo}
        strokeWidth={size === 'small' ? 6 : 8}
      />
      {showInfo && (
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>已处理: {progress.downloaded}</span>
          <span>总计: {progress.total}</span>
        </div>
      )}
    </div>
  );
};

export default ProgressBar;

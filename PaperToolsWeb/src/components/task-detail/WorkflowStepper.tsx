import React from 'react';
import { Steps } from 'antd';
import { 
  CloudDownloadOutlined, 
  TagsOutlined, 
  BulbOutlined,
  CheckCircleOutlined,
  LoadingOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import type { TaskStatus } from '../../services/types';

interface WorkflowStepperProps {
  currentStatus: TaskStatus['status'];
  progress?: {
    total: number;
    downloaded: number;
  };
  tagSessions: number;
  batchTaggingSessions: number;
  onStepClick?: (step: number) => void;
}

const WorkflowStepper: React.FC<WorkflowStepperProps> = ({
  currentStatus,
  progress,
  tagSessions,
  batchTaggingSessions,
  onStepClick
}) => {
  // 根据任务状态确定当前步骤
  const getCurrentStep = () => {
    switch (currentStatus) {
      case 'pending':
        return 0;
      case 'running':
        return 0;
      case 'completed':
        return tagSessions > 0 ? (batchTaggingSessions > 0 ? 3 : 1) : 1;
      case 'failed':
        return 0;
      default:
        return 0;
    }
  };

  // 获取步骤状态
  const getStepStatus = (stepIndex: number): "error" | "finish" | "process" | "wait" => {
    const currentStep = getCurrentStep();
    
    if (currentStatus === 'failed' && stepIndex === 0) {
      return 'error';
    }
    
    if (stepIndex < currentStep) {
      return 'finish';
    } else if (stepIndex === currentStep) {
      if (currentStatus === 'running') {
        return 'process';
      } else if (currentStatus === 'completed') {
        return 'finish';
      } else {
        return 'wait';
      }
    } else {
      return 'wait';
    }
  };

  // 获取步骤图标
  const getStepIcon = (stepIndex: number) => {
    const status = getStepStatus(stepIndex);
    
    switch (status) {
      case 'process':
        return <LoadingOutlined />;
      case 'error':
        return <ExclamationCircleOutlined />;
      case 'finish':
        return <CheckCircleOutlined />;
      default:
        switch (stepIndex) {
          case 0:
            return <CloudDownloadOutlined />;
          case 1:
            return <TagsOutlined />;
          case 2:
            return <BulbOutlined />;
          default:
            return null;
        }
    }
  };

  const steps = [
    {
      title: '文献爬取',
      description: currentStatus === 'running' && progress 
        ? `${progress.downloaded}/${progress.total} 已下载`
        : currentStatus === 'completed' 
        ? '爬取完成' 
        : '等待开始',
      icon: getStepIcon(0),
      status: getStepStatus(0),
    },
    {
      title: '标签生成',
      description: tagSessions > 0 
        ? `${tagSessions} 个会话` 
        : '未开始',
      icon: getStepIcon(1),
      status: getStepStatus(1),
    },
    {
      title: '批量标注',
      description: batchTaggingSessions > 0 
        ? `${batchTaggingSessions} 个标注任务` 
        : '未开始',
      icon: getStepIcon(2),
      status: getStepStatus(2),
    },
  ];

  return (
    <div className="workflow-stepper">
      <Steps
        current={getCurrentStep()}
        items={steps}
        onChange={onStepClick}
        className="mb-6"
      />
    </div>
  );
};

export default WorkflowStepper;

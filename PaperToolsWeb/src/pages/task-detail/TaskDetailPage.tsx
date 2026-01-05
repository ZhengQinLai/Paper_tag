import React, { useState, useEffect } from 'react';
import { Card, Row, Col, Button, Space, message, Spin, Alert } from 'antd';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { 
  WorkflowStepper, 
  TaskOverview, 
  TagGenerationStep, 
  BatchTaggingStep 
} from '../../components/task-detail';
import { LoadingSpinner } from '../../components/ui';
import { useTaskStore } from '../../stores/taskStore';
import { api } from '../../services/api';
import type { Task } from '../../services/types';

const TaskDetailPage: React.FC = () => {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const { getTaskById, refreshTaskStatus, deleteTask } = useTaskStore();
  
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);

  // 加载任务数据
  useEffect(() => {
    if (taskId) {
      loadTaskData();
      
      // 设置定时刷新
      const interval = setInterval(() => {
        if (task && (task.status === 'running' || task.status === 'pending')) {
          refreshTask();
        }
      }, 10000); // 每10秒刷新一次

      return () => clearInterval(interval);
    }
  }, [taskId]);

  const loadTaskData = async () => {
    if (!taskId) return;

    try {
      setLoading(true);
      setError(null);

      // 先从store中获取任务
      let taskData = getTaskById(taskId);
      
      if (!taskData) {
        // 如果store中没有，则从API获取任务状态
        const taskStatus = await api.tasks.getStatus(taskId);
        taskData = {
          id: taskStatus.task_id,
          title: taskStatus.task_id, // 临时使用task_id作为标题
          status: taskStatus.status,
          progress: taskStatus.progress,
          message: taskStatus.message,
          error_info: taskStatus.error_info || undefined,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          tag_sessions: [],
          batch_tagging_sessions: []
        };
      }

      // 加载标签会话信息
      try {
        const tagsResponse = await api.tags.get(taskId);
        taskData.tag_sessions = tagsResponse.sessions || [];
        // 更新任务标题
        if (tagsResponse.article_title) {
          taskData.title = tagsResponse.article_title;
        }
      } catch (error) {
        console.warn('Failed to load tag sessions:', error);
      }

      // 加载批量标注会话信息
      try {
        const taskStatus = await api.tasks.getStatus(taskId);
        const batchTaggingStatus = taskStatus.batch_tagging_status || {};
        
        const batchSessions = Object.entries(batchTaggingStatus).map(([sessionKey, status]: [string, any]) => {
          const sessionId = parseInt(sessionKey.replace('session_', ''));
          return {
            session_id: sessionId,
            task_id: taskId,
            status: status.status,
            progress: status.progress,
            message: status.message,
            results_file: status.results_file,
            started_at: status.started_at,
            completed_at: status.completed_at,
            error_info: status.error_info
          };
        });

        taskData.batch_tagging_sessions = batchSessions;
      } catch (error) {
        console.warn('Failed to load batch tagging sessions:', error);
      }

      setTask(taskData);
      
      // 根据任务状态设置当前步骤
      if (taskData.status === 'completed' && taskData.tag_sessions.length > 0) {
        setCurrentStep(1); // 标签生成步骤
      } else if (taskData.batch_tagging_sessions.length > 0) {
        setCurrentStep(2); // 批量标注步骤
      } else {
        setCurrentStep(0); // 文献爬取步骤
      }

    } catch (error) {
      console.error('Failed to load task data:', error);
      setError('加载任务数据失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const refreshTask = async () => {
    if (!taskId) return;
    
    try {
      await refreshTaskStatus(taskId);
      const updatedTask = getTaskById(taskId);
      if (updatedTask) {
        setTask(updatedTask);
      }
    } catch (error) {
      console.error('Failed to refresh task:', error);
    }
  };

  const handleTaskUpdate = (updates: Partial<Task>) => {
    if (task) {
      const updatedTask = { ...task, ...updates };
      setTask(updatedTask);
    }
  };

  const handleDeleteTask = async () => {
    if (!taskId) return;
    
    try {
      await deleteTask(taskId);
      message.success('任务删除成功');
      navigate('/tasks');
    } catch (error) {
      message.error('删除任务失败: ' + (error as Error).message);
    }
  };

  const handleStepClick = (step: number) => {
    setCurrentStep(step);
  };

  const renderStepContent = () => {
    if (!task) return null;

    switch (currentStep) {
      case 0:
        return (
          <Card title="文献爬取" className="min-h-96">
            <div className="space-y-4">
              <Alert
                message="文献爬取状态"
                description={
                  <div className="space-y-2">
                    <div>状态: {task.status}</div>
                    <div>消息: {task.message}</div>
                    {task.progress && (
                      <div>
                        进度: {task.progress.downloaded}/{task.progress.total} 
                        ({Math.round((task.progress.downloaded / task.progress.total) * 100)}%)
                      </div>
                    )}
                    {task.error_info && (
                      <div className="text-red-600">错误: {task.error_info}</div>
                    )}
                  </div>
                }
                type={task.status === 'failed' ? 'error' : task.status === 'completed' ? 'success' : 'info'}
                showIcon
              />
              
              {task.status === 'completed' && (
                <div className="text-center">
                  <Button 
                    type="primary" 
                    onClick={() => setCurrentStep(1)}
                  >
                    开始标签生成
                  </Button>
                </div>
              )}
            </div>
          </Card>
        );
      
      case 1:
        return <TagGenerationStep task={task} onTaskUpdate={handleTaskUpdate} />;
      
      case 2:
        return <BatchTaggingStep task={task} onTaskUpdate={handleTaskUpdate} />;
      
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-96">
        <LoadingSpinner size="large" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="flex items-center space-x-4">
          <Button 
            icon={<ArrowLeftOutlined />} 
            onClick={() => navigate('/tasks')}
          >
            返回任务列表
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">任务详情</h1>
            <p className="text-gray-600 mt-1">任务 ID: {taskId}</p>
          </div>
        </div>
        
        <Alert
          message="加载失败"
          description={error}
          type="error"
          showIcon
          action={
            <Button size="small" onClick={loadTaskData}>
              重试
            </Button>
          }
        />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="space-y-6">
        <div className="flex items-center space-x-4">
          <Button 
            icon={<ArrowLeftOutlined />} 
            onClick={() => navigate('/tasks')}
          >
            返回任务列表
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">任务详情</h1>
            <p className="text-gray-600 mt-1">任务 ID: {taskId}</p>
          </div>
        </div>
        
        <Alert
          message="任务不存在"
          description="找不到指定的任务，可能已被删除。"
          type="warning"
          showIcon
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 页面头部 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button 
            icon={<ArrowLeftOutlined />} 
            onClick={() => navigate('/tasks')}
          >
            返回任务列表
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{task.title}</h1>
            <p className="text-gray-600 mt-1">任务 ID: {task.id}</p>
          </div>
        </div>
        
        <Space>
          <Button onClick={refreshTask}>
            刷新状态
          </Button>
        </Space>
      </div>

      {/* 工作流步骤指示器 */}
      <WorkflowStepper
        currentStatus={task.status}
        progress={task.progress}
        tagSessions={task.tag_sessions.length}
        batchTaggingSessions={task.batch_tagging_sessions.length}
        onStepClick={handleStepClick}
      />

      {/* 主要内容区域 */}
      <Row gutter={24}>
        {/* 左侧边栏 */}
        <Col xs={24} lg={8}>
          <div className="space-y-6">
            <TaskOverview 
              task={task} 
              onRefresh={refreshTask}
              onDelete={handleDeleteTask}
            />
          </div>
        </Col>

        {/* 右侧主要内容 */}
        <Col xs={24} lg={16}>
          {renderStepContent()}
        </Col>
      </Row>
    </div>
  );
};

export default TaskDetailPage;

import React, { useState, useEffect } from 'react';
import { 
  Card, 
  Button, 
  Select, 
  Progress, 
  Table, 
  Tag, 
  Space, 
  Modal, 
  Form, 
  message,
  Tooltip,
  Alert,
  Empty,
  Descriptions,
  Divider
} from 'antd';
import { 
  PlayCircleOutlined, 
  PauseCircleOutlined, 
  StopOutlined, 
  DownloadOutlined,
  ReloadOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined
} from '@ant-design/icons';
import type { 
  Task, 
  TagSession, 
  BatchTaggingRequest, 
  BatchTaggingStatusResponse,
  BatchTaggingSession 
} from '../../services/types';
import { api, apiClient } from '../../services/api';

interface BatchTaggingStepProps {
  task: Task;
  onTaskUpdate: (updates: Partial<Task>) => void;
}

const BatchTaggingStep: React.FC<BatchTaggingStepProps> = ({
  task,
  onTaskUpdate
}) => {
  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState<BatchTaggingSession[]>([]);
  const [tagSessions, setTagSessions] = useState<TagSession[]>([]);
  const [showStartModal, setShowStartModal] = useState(false);
  const [selectedSession, setSelectedSession] = useState<BatchTaggingSession | null>(null);
  const [form] = Form.useForm();

  // 轮询状态更新
  useEffect(() => {
    const interval = setInterval(() => {
      const runningSessions = sessions.filter(s => s.status === 'running');
      if (runningSessions.length > 0) {
        runningSessions.forEach(session => {
          refreshSessionStatus(session.task_id, session.session_id);
        });
      }
    }, 5000); // 每5秒更新一次

    return () => clearInterval(interval);
  }, [sessions]);

  // 加载数据
  useEffect(() => {
    loadData();
  }, [task.id]);

  const loadData = async () => {
    await Promise.all([
      loadTagSessions(),
      loadBatchTaggingSessions()
    ]);
  };

  const loadTagSessions = async () => {
    try {
      const response = await api.tags.get(task.id);
      setTagSessions(response.sessions || []);
    } catch (error) {
      console.error('Failed to load tag sessions:', error);
    }
  };

  const loadBatchTaggingSessions = async () => {
    try {
      // 从任务状态中获取批量标注会话信息
      const taskStatus = await api.tasks.getStatus(task.id);
      const batchTaggingStatus = taskStatus.batch_tagging_status || {};
      
      const batchSessions: BatchTaggingSession[] = Object.entries(batchTaggingStatus).map(([sessionKey, status]: [string, any]) => {
        const sessionId = parseInt(sessionKey.replace('session_', ''));
        return {
          session_id: sessionId,
          task_id: task.id,
          status: status.status,
          progress: status.progress,
          message: status.message,
          results_file: status.results_file,
          started_at: status.started_at,
          completed_at: status.completed_at,
          error_info: status.error_info
        };
      });

      setSessions(batchSessions);
      
      // 更新任务中的批量标注会话信息
      onTaskUpdate({
        batch_tagging_sessions: batchSessions
      });
    } catch (error) {
      console.error('Failed to load batch tagging sessions:', error);
    }
  };

  const refreshSessionStatus = async (taskId: string, sessionId: number) => {
    try {
      const response = await api.tagging.getStatus(taskId, sessionId);
      
      setSessions(prev => prev.map(session => 
        session.session_id === sessionId 
          ? {
              ...session,
              status: response.status.status,
              progress: response.status.progress,
              message: response.status.message,
              results_file: response.status.results_file || undefined,
              completed_at: response.status.completed_at || undefined,
              error_info: response.status.error_info || undefined
            }
          : session
      ));
    } catch (error) {
      console.error('Failed to refresh session status:', error);
    }
  };

  const handleStartBatchTagging = async (values: { sessionId: number; batchSize: number }) => {
    try {
      setLoading(true);
      const request: BatchTaggingRequest = {
        task_id: task.id,
        session_id: values.sessionId,
        batch_size: values.batchSize
      };

      const response = await api.tagging.run(request);
      message.success('批量标注任务已启动');
      
      // 添加新的批量标注会话
      const newSession: BatchTaggingSession = {
        session_id: values.sessionId,
        task_id: task.id,
        status: 'running',
        message: '批量标注正在进行中...',
        started_at: new Date().toISOString()
      };

      setSessions(prev => [...prev.filter(s => s.session_id !== values.sessionId), newSession]);
      setShowStartModal(false);
      form.resetFields();
    } catch (error) {
      console.error('Failed to start batch tagging:', error);
      message.error('启动批量标注失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleStopBatchTagging = async (sessionId: number) => {
    Modal.confirm({
      title: '确认停止',
      content: '确定要停止这个批量标注任务吗？',
      icon: <ExclamationCircleOutlined />,
      okText: '停止',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await api.tagging.stop(task.id, sessionId);
          message.success('批量标注任务已停止');
          await refreshSessionStatus(task.id, sessionId);
        } catch (error) {
          console.error('Failed to stop batch tagging:', error);
          message.error('停止批量标注失败');
        }
      }
    });
  };

  const handleDownloadResults = async (sessionId: number) => {
    try {
      const blob = await api.tagging.getResults(task.id, sessionId);
      const filename = `batch_tagging_results_${task.id}_session_${sessionId}.yaml`;
      apiClient.downloadFile(blob, filename);
      message.success('结果文件下载成功');
    } catch (error) {
      console.error('Failed to download results:', error);
      message.error('下载结果文件失败');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'green';
      case 'running':
        return 'blue';
      case 'failed':
        return 'red';
      case 'not_started':
        return 'default';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircleOutlined />;
      case 'running':
        return <ClockCircleOutlined />;
      case 'failed':
        return <ExclamationCircleOutlined />;
      default:
        return null;
    }
  };

  const formatTimestamp = (timestamp?: string) => {
    return timestamp ? new Date(timestamp).toLocaleString('zh-CN') : '-';
  };

  const getProgressPercentage = (progress?: Record<string, number>) => {
    if (!progress || !progress.total_articles) return 0;
    return Math.round((progress.processed_articles / progress.total_articles) * 100);
  };

  const columns = [
    {
      title: '会话ID',
      dataIndex: 'session_id',
      key: 'session_id',
      render: (sessionId: number) => `#${sessionId}`
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={getStatusColor(status)} icon={getStatusIcon(status)}>
          {status}
        </Tag>
      )
    },
    {
      title: '进度',
      dataIndex: 'progress',
      key: 'progress',
      render: (progress: Record<string, number>) => {
        if (!progress) return '-';
        const percentage = getProgressPercentage(progress);
        return (
          <div className="w-32">
            <Progress 
              percent={percentage} 
              size="small"
              format={() => `${progress.processed_articles || 0}/${progress.total_articles || 0}`}
            />
          </div>
        );
      }
    },
    {
      title: '开始时间',
      dataIndex: 'started_at',
      key: 'started_at',
      render: formatTimestamp
    },
    {
      title: '完成时间',
      dataIndex: 'completed_at',
      key: 'completed_at',
      render: formatTimestamp
    },
    {
      title: '操作',
      key: 'actions',
      render: (record: BatchTaggingSession) => (
        <Space>
          {record.status === 'running' && (
            <Tooltip title="停止任务">
              <Button 
                type="text" 
                danger
                icon={<StopOutlined />}
                onClick={() => handleStopBatchTagging(record.session_id)}
              />
            </Tooltip>
          )}
          {record.status === 'completed' && record.results_file && (
            <Tooltip title="下载结果">
              <Button 
                type="text"
                icon={<DownloadOutlined />}
                onClick={() => handleDownloadResults(record.session_id)}
              />
            </Tooltip>
          )}
          <Tooltip title="刷新状态">
            <Button 
              type="text"
              icon={<ReloadOutlined />}
              onClick={() => refreshSessionStatus(record.task_id, record.session_id)}
            />
          </Tooltip>
        </Space>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* 操作栏 */}
      <Card size="small">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <PlayCircleOutlined className="text-green-500" />
            <span className="font-medium">批量标注管理</span>
            <Tag color="green">{sessions.length} 个任务</Tag>
          </div>
          
          <Space>
            <Button 
              icon={<PlayCircleOutlined />}
              onClick={() => setShowStartModal(true)}
              type="primary"
              disabled={tagSessions.length === 0}
            >
              启动批量标注
            </Button>
            <Button 
              icon={<ReloadOutlined />}
              onClick={loadBatchTaggingSessions}
              loading={loading}
            >
              刷新
            </Button>
          </Space>
        </div>
      </Card>

      {/* 前置条件检查 */}
      {tagSessions.length === 0 && (
        <Alert
          message="无法启动批量标注"
          description="请先完成标签生成步骤，创建至少一个标签会话。"
          type="warning"
          showIcon
        />
      )}

      {/* 批量标注任务列表 */}
      <Card title="批量标注任务">
        {sessions.length === 0 ? (
          <Empty 
            description="暂无批量标注任务"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            {tagSessions.length > 0 && (
              <Button 
                type="primary" 
                icon={<PlayCircleOutlined />}
                onClick={() => setShowStartModal(true)}
              >
                启动第一个批量标注任务
              </Button>
            )}
          </Empty>
        ) : (
          <Table
            columns={columns}
            dataSource={sessions}
            rowKey="session_id"
            pagination={false}
            expandable={{
              expandedRowRender: (record) => (
                <div className="p-4 bg-gray-50">
                  <Descriptions column={2} size="small">
                    <Descriptions.Item label="任务消息">
                      {record.message || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="结果文件">
                      {record.results_file || '-'}
                    </Descriptions.Item>
                    {record.error_info && (
                      <Descriptions.Item label="错误信息" span={2}>
                        <div className="text-red-600 bg-red-50 p-2 rounded">
                          {record.error_info}
                        </div>
                      </Descriptions.Item>
                    )}
                  </Descriptions>
                </div>
              )
            }}
          />
        )}
      </Card>

      {/* 启动批量标注模态框 */}
      <Modal
        title="启动批量标注"
        open={showStartModal}
        onCancel={() => {
          setShowStartModal(false);
          form.resetFields();
        }}
        footer={null}
        width={500}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleStartBatchTagging}
          initialValues={{ batchSize: 1 }}
        >
          <Form.Item
            name="sessionId"
            label="选择标签会话"
            rules={[{ required: true, message: '请选择标签会话' }]}
          >
            <Select placeholder="请选择要使用的标签会话">
              {tagSessions.map(session => (
                <Select.Option key={session.session_id} value={session.session_id}>
                  会话 #{session.session_id} - {session.tags.length} 个标签
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="batchSize"
            label="批处理大小"
            help="目前固定为1，后续版本将支持自定义"
          >
            <Select disabled>
              <Select.Option value={1}>1</Select.Option>
            </Select>
          </Form.Item>

          <Divider />

          <Alert
            message="注意事项"
            description={
              <ul className="text-sm mt-2 space-y-1">
                <li>• 批量标注将对所有已下载的PDF文件进行处理</li>
                <li>• 处理时间取决于文件数量和大小</li>
                <li>• 任务启动后可以随时停止</li>
                <li>• 完成后可以下载YAML格式的结果文件</li>
              </ul>
            }
            type="info"
            showIcon
          />

          <Form.Item className="mt-4 mb-0">
            <div className="flex justify-end space-x-2">
              <Button onClick={() => setShowStartModal(false)}>
                取消
              </Button>
              <Button 
                type="primary" 
                htmlType="submit"
                loading={loading}
              >
                启动标注
              </Button>
            </div>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default BatchTaggingStep;

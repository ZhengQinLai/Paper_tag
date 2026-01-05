import React, { useState, useEffect } from 'react';
import { 
  Card, 
  Button, 
  Input, 
  Select, 
  List, 
  Tag, 
  Space, 
  Modal, 
  Form, 
  message,
  Tooltip,
  Collapse,
  Empty,
  Spin
} from 'antd';
import { 
  PlusOutlined, 
  DeleteOutlined, 
  EditOutlined, 
  CopyOutlined,
  BulbOutlined,
  TagsOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import type { Task, TagSession, TagGenerationRequest } from '../../services/types';
import { api } from '../../services/api';

const { TextArea } = Input;
const { Panel } = Collapse;

interface TagGenerationStepProps {
  task: Task;
  onTaskUpdate: (updates: Partial<Task>) => void;
}

const TagGenerationStep: React.FC<TagGenerationStepProps> = ({
  task,
  onTaskUpdate
}) => {
  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState<TagSession[]>([]);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [activeSession, setActiveSession] = useState<number | null>(null);
  const [form] = Form.useForm();

  // 加载标签会话数据
  useEffect(() => {
    loadTagSessions();
  }, [task.id]);

  const loadTagSessions = async () => {
    try {
      setLoading(true);
      const response = await api.tags.get(task.id);
      setSessions(response.sessions || []);
      
      // 更新任务中的标签会话信息
      onTaskUpdate({
        tag_sessions: response.sessions || []
      });
    } catch (error) {
      console.error('Failed to load tag sessions:', error);
      message.error('加载标签会话失败');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateTags = async (values: { prompt: string; sessionId?: number }) => {
    try {
      setLoading(true);
      const request: TagGenerationRequest = {
        task_id: task.id,
        prompt: values.prompt,
        session_id: values.sessionId || null
      };

      const response = await api.tags.generate(request);
      message.success('标签生成成功');
      
      // 重新加载会话数据
      await loadTagSessions();
      setShowGenerateModal(false);
      form.resetFields();
    } catch (error) {
      console.error('Failed to generate tags:', error);
      message.error('标签生成失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (sessionId: number) => {
    Modal.confirm({
      title: '确认删除',
      content: '确定要删除这个标签会话吗？此操作不可撤销。',
      icon: <ExclamationCircleOutlined />,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await api.tags.deleteSession(task.id, sessionId);
          message.success('会话删除成功');
          await loadTagSessions();
        } catch (error) {
          console.error('Failed to delete session:', error);
          message.error('删除会话失败');
        }
      }
    });
  };

  const handleDuplicateSession = (session: TagSession) => {
    form.setFieldsValue({
      prompt: session.prompt,
      sessionId: undefined // 创建新会话
    });
    setShowGenerateModal(true);
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString('zh-CN');
  };

  const getSessionStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'green';
      case 'running':
        return 'blue';
      case 'failed':
        return 'red';
      default:
        return 'default';
    }
  };

  const promptSuggestions = [
    '请为这篇文章生成相关的研究领域标签',
    '提取文章中的核心技术概念和方法',
    '识别文章涉及的应用场景和行业领域',
    '分析文章的研究方法和实验设计',
    '总结文章的主要贡献和创新点'
  ];

  return (
    <div className="space-y-6">
      {/* 操作栏 */}
      <Card size="small">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <TagsOutlined className="text-blue-500" />
            <span className="font-medium">标签生成管理</span>
            <Tag color="blue">{sessions.length} 个会话</Tag>
          </div>
          
          <Space>
            <Button 
              icon={<BulbOutlined />}
              onClick={() => setShowGenerateModal(true)}
              type="primary"
            >
              生成标签
            </Button>
            <Button 
              icon={<BulbOutlined />}
              onClick={loadTagSessions}
              loading={loading}
            >
              刷新
            </Button>
          </Space>
        </div>
      </Card>

      {/* 会话列表 */}
      <Card title="标签会话" loading={loading}>
        {sessions.length === 0 ? (
          <Empty 
            description="暂无标签会话"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            <Button 
              type="primary" 
              icon={<PlusOutlined />}
              onClick={() => setShowGenerateModal(true)}
            >
              创建第一个会话
            </Button>
          </Empty>
        ) : (
          <Collapse 
            activeKey={activeSession ? [activeSession] : []}
            onChange={(keys) => setActiveSession(keys.length > 0 ? Number(keys[0]) : null)}
          >
            {sessions.map((session) => (
              <Panel
                key={session.session_id}
                header={
                  <div className="flex justify-between items-center w-full">
                    <div className="flex items-center space-x-3">
                      <span className="font-medium">
                        会话 #{session.session_id}
                      </span>
                      <Tag color={getSessionStatusColor(session.status)}>
                        {session.status}
                      </Tag>
                      <span className="text-sm text-gray-500">
                        {formatTimestamp(session.timestamp)}
                      </span>
                    </div>
                    
                    <Space onClick={(e) => e.stopPropagation()}>
                      <Tooltip title="复制会话">
                        <Button 
                          type="text" 
                          size="small"
                          icon={<CopyOutlined />}
                          onClick={() => handleDuplicateSession(session)}
                        />
                      </Tooltip>
                      <Tooltip title="删除会话">
                        <Button 
                          type="text" 
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => handleDeleteSession(session.session_id)}
                        />
                      </Tooltip>
                    </Space>
                  </div>
                }
              >
                <div className="space-y-4">
                  {/* 提示词 */}
                  <div>
                    <div className="text-sm font-medium text-gray-700 mb-2">
                      提示词:
                    </div>
                    <div className="bg-gray-50 p-3 rounded text-sm">
                      {session.prompt}
                    </div>
                  </div>

                  {/* 生成的标签 */}
                  <div>
                    <div className="text-sm font-medium text-gray-700 mb-2">
                      生成的标签 ({session.tags.length} 个):
                    </div>
                    <div className="space-y-2">
                      {session.tags.map((tagItem, index) => (
                        <div key={index} className="border rounded p-3">
                          <div className="flex items-center justify-between mb-2">
                            <Tag color="blue" className="text-sm">
                              {tagItem.tag}
                            </Tag>
                          </div>
                          <div className="text-sm text-gray-600">
                            {tagItem.explanation}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 模型信息 */}
                  <div className="text-xs text-gray-500 border-t pt-2">
                    使用模型: {session.model_used}
                  </div>
                </div>
              </Panel>
            ))}
          </Collapse>
        )}
      </Card>

      {/* 生成标签模态框 */}
      <Modal
        title="生成标签"
        open={showGenerateModal}
        onCancel={() => {
          setShowGenerateModal(false);
          form.resetFields();
        }}
        footer={null}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleGenerateTags}
        >
          <Form.Item
            name="prompt"
            label="提示词"
            rules={[{ required: true, message: '请输入提示词' }]}
          >
            <TextArea
              rows={4}
              placeholder="请描述您希望生成什么类型的标签..."
            />
          </Form.Item>

          <Form.Item label="快速选择">
            <div className="space-y-2">
              {promptSuggestions.map((suggestion, index) => (
                <Button
                  key={index}
                  type="dashed"
                  size="small"
                  block
                  onClick={() => form.setFieldsValue({ prompt: suggestion })}
                  className="text-left"
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          </Form.Item>

          <Form.Item>
            <div className="flex justify-end space-x-2">
              <Button onClick={() => setShowGenerateModal(false)}>
                取消
              </Button>
              <Button 
                type="primary" 
                htmlType="submit"
                loading={loading}
              >
                生成标签
              </Button>
            </div>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default TagGenerationStep;

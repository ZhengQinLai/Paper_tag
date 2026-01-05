import React, { useState, useEffect, useMemo } from 'react';
import { Card, Row, Col, Select, Button, Space, Input, message, Tag, Progress } from 'antd';
import { 
  CopyOutlined,
  ReloadOutlined,
  TagsOutlined,
  FileTextOutlined,
  PieChartOutlined
} from '@ant-design/icons';
import * as yaml from 'js-yaml';
import { LoadingSpinner, EmptyState } from '../../components/ui';
import { useTaskStore, useTaskList } from '../../stores/taskStore';
import { api } from '../../services/api';
import type { TagsListResponse, TagWithExplanation } from '../../services/types';

const { Option } = Select;

interface TaggingResult {
  article_title: string;
  pdf_file: string;
  tags: Array<{
    tag: string;
    explanation: string;
    confidence_score: number;
    relevant_sections: string[];
  }>;
  processing_time: number;
  model_used: string;
}

interface TaggingResultsData {
  session_info: {
    session_id: number;
    task_id: string;
    tags_used: TagWithExplanation[];
    started_at: string;
    completed_at: string;
    total_articles: number;
    processed_articles: number;
  };
  results: TaggingResult[];
}

const AnalyticsPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [selectedTask, setSelectedTask] = useState<string>('');
  const [selectedSession, setSelectedSession] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [rootDirectory, setRootDirectory] = useState('/home/laizhq/project/PaperTools/output');
  const [destinationDirectory, setDestinationDirectory] = useState('/home/laizhq/PaperReading');
  const [tagsData, setTagsData] = useState<TagsListResponse | null>(null);
  const [taggingResults, setTaggingResults] = useState<TaggingResultsData | null>(null);
  
  const tasks = useTaskList();
  const { fetchTasks } = useTaskStore();

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // 获取选中任务的标签会话
  useEffect(() => {
    if (selectedTask) {
      loadTagsData(selectedTask);
    } else {
      setTagsData(null);
      setSelectedSession(null);
    }
  }, [selectedTask]);

  // 获取选中会话的标注结果
  useEffect(() => {
    if (selectedTask && selectedSession !== null) {
      loadTaggingResults(selectedTask, selectedSession);
    } else {
      setTaggingResults(null);
    }
  }, [selectedTask, selectedSession]);

  const loadTagsData = async (taskId: string) => {
    try {
      setLoading(true);
      const data = await api.tags.get(taskId);
      setTagsData(data);
      // 自动选择第一个会话
      if (data.sessions.length > 0) {
        setSelectedSession(data.sessions[0].session_id);
      }
    } catch (error) {
      message.error('获取标签数据失败：' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const loadTaggingResults = async (taskId: string, sessionId: number) => {
    try {
      setLoading(true);
      const blob = await api.tagging.getResults(taskId, sessionId);
      const text = await blob.text();
      
      // 尝试解析YAML格式的结果
      try {
        // 首先尝试作为JSON解析
        const data = JSON.parse(text) as TaggingResultsData;
        setTaggingResults(data);
      } catch (jsonError) {
        try {
          // 如果JSON解析失败，尝试作为YAML解析
          const data = yaml.load(text) as TaggingResultsData;
          setTaggingResults(data);
        } catch (yamlError) {
          console.error('Failed to parse results as JSON or YAML:', jsonError, yamlError);
          message.error('无法解析标注结果文件格式');
          setTaggingResults(null);
        }
      }
    } catch (error) {
      message.error('获取标注结果失败：' + (error as Error).message);
      setTaggingResults(null);
    } finally {
      setLoading(false);
    }
  };

  // 计算筛选后的文章数据
  const filteredResults = useMemo(() => {
    if (!taggingResults || selectedTags.length === 0) {
      return [];
    }

    return taggingResults.results.filter(result => {
      // 检查文章是否包含所有选中的标签
      const articleTags = result.tags.map(t => t.tag);
      return selectedTags.every(selectedTag => articleTags.includes(selectedTag));
    });
  }, [taggingResults, selectedTags]);

  // 获取可用的标签列表
  const availableTags = useMemo(() => {
    if (!tagsData || !selectedSession) return [];
    
    const session = tagsData.sessions.find(s => s.session_id === selectedSession);
    return session?.tags || [];
  }, [tagsData, selectedSession]);

  const handleRefresh = async () => {
    try {
      setLoading(true);
      await fetchTasks();
      if (selectedTask) {
        await loadTagsData(selectedTask);
      }
      message.success('数据已刷新');
    } catch (error) {
      message.error('刷新失败：' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPaths = () => {
    if (!selectedTask || filteredResults.length === 0) {
      message.warning('请先选择任务和标签');
      return;
    }

    const paths = filteredResults.map(result => 
      `@${rootDirectory}/${selectedTask}/pdfs/${result.pdf_file}`
    ).join('\n');

    // 尝试使用现代的 Clipboard API
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(paths).then(() => {
        message.success(`已复制 ${filteredResults.length} 个文件路径到剪贴板`);
      }).catch(() => {
        // 如果现代API失败，使用备用方法
        fallbackCopyToClipboard(paths);
      });
    } else {
      // 使用备用方法
      fallbackCopyToClipboard(paths);
    }
  };

  const fallbackCopyToClipboard = (text: string) => {
    try {
      // 创建一个临时的 textarea 元素
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '-999999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      
      // 尝试执行复制命令
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      
      if (successful) {
        message.success(`已复制 ${filteredResults.length} 个文件路径到剪贴板`);
      } else {
        message.error('复制失败，请手动复制以下内容：');
        console.log('复制内容：', text);
        // 可以考虑显示一个模态框让用户手动复制
        showCopyModal(text);
      }
    } catch (err) {
      message.error('复制失败，请手动复制以下内容：');
      console.log('复制内容：', text);
      showCopyModal(text);
    }
  };

  const showCopyModal = (text: string) => {
    // 使用 Ant Design 的 Modal 显示内容供用户手动复制
    const modal = document.createElement('div');
    modal.innerHTML = `
      <div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 9999; display: flex; align-items: center; justify-content: center;">
        <div style="background: white; padding: 20px; border-radius: 8px; max-width: 80%; max-height: 80%; overflow: auto;">
          <h3>请手动复制以下内容：</h3>
          <textarea readonly style="width: 100%; height: 200px; margin: 10px 0; font-family: monospace;">${text}</textarea>
          <button onclick="this.closest('div').parentElement.remove()" style="padding: 8px 16px; background: #1890ff; color: white; border: none; border-radius: 4px; cursor: pointer;">关闭</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  };

  const handleCopyFiles = () => {
    if (!selectedTask || filteredResults.length === 0) {
      message.warning('请先选择任务和标签');
      return;
    }

    const sourceFiles = filteredResults.map(result => 
      `'${rootDirectory}/${selectedTask}/pdfs/${result.pdf_file}'`
    ).join(' ');

    const command = `mkdir -p '${destinationDirectory}' && cp ${sourceFiles} '${destinationDirectory}'`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(command).then(() => {
        message.success('复制命令已成功复制到剪贴板');
      }).catch(() => {
        fallbackCopyToClipboard(command);
      });
    } else {
      fallbackCopyToClipboard(command);
    }
  };

  const handleTagToggle = (tag: string) => {
    setSelectedTags(prev => 
      prev.includes(tag) 
        ? prev.filter(t => t !== tag)
        : [...prev, tag]
    );
  };

  if (tasks.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">数据分析</h1>
          <p className="text-gray-600 mt-1">基于标签筛选的文献分析</p>
        </div>
        
        <EmptyState
          title="暂无分析数据"
          description="请先创建一些任务以生成分析数据"
          showAction={false}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 页面头部 */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">数据分析</h1>
          <p className="text-gray-600 mt-1">基于标签筛选的文献分析</p>
        </div>
        
        <Space>
          <Button 
            icon={<ReloadOutlined />}
            onClick={handleRefresh}
            loading={loading}
          >
            刷新数据
          </Button>
        </Space>
      </div>

      {/* 选择控制面板 */}
      <Card size="small">
        <div className="flex flex-wrap gap-4 items-center">
          <div className="flex items-center space-x-2">
            <span className="text-sm font-medium">任务选择:</span>
            <Select
              placeholder="选择要分析的任务"
              value={selectedTask}
              onChange={setSelectedTask}
              style={{ minWidth: 250 }}
              allowClear
            >
              {tasks.map(task => (
                <Option key={task.id} value={task.id}>
                  {task.title.length > 40 ? task.title.substring(0, 40) + '...' : task.title}
                </Option>
              ))}
            </Select>
          </div>
          
          {tagsData && (
            <div className="flex items-center space-x-2">
              <span className="text-sm font-medium">会话选择:</span>
              <Select
                placeholder="选择标签会话"
                value={selectedSession}
                onChange={setSelectedSession}
                style={{ minWidth: 200 }}
              >
                {tagsData.sessions.map(session => (
                  <Option key={session.session_id} value={session.session_id}>
                    会话 {session.session_id} ({session.tags.length} 个标签)
                  </Option>
                ))}
              </Select>
            </div>
          )}
        </div>
      </Card>

      {/* 标签选择区域 */}
      {availableTags.length > 0 && (
        <Card 
          title={
            <div className="flex items-center space-x-2">
              <TagsOutlined />
              <span>标签选择</span>
              <span className="text-sm text-gray-500">
                (已选择 {selectedTags.length} 个标签)
              </span>
            </div>
          }
          size="small"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {availableTags.map(tagInfo => (
                <Tag.CheckableTag
                  key={tagInfo.tag}
                  checked={selectedTags.includes(tagInfo.tag)}
                  onChange={() => handleTagToggle(tagInfo.tag)}
                  className="px-3 py-1 text-sm"
                >
                  {tagInfo.tag}
                </Tag.CheckableTag>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* 标签含义展示 */}
      {selectedTags.length > 0 && (
        <Card 
          title={
            <div className="flex items-center space-x-2">
              <FileTextOutlined />
              <span>标签含义</span>
            </div>
          }
          size="small"
        >
          <div className="space-y-3">
            {selectedTags.map(tagName => {
              const tagInfo = availableTags.find(t => t.tag === tagName);
              return (
                <div key={tagName} className="border-l-4 border-blue-500 pl-4">
                  <div className="font-medium text-gray-900">{tagName}</div>
                  <div className="text-sm text-gray-600 mt-1">
                    {tagInfo?.explanation || '暂无说明'}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* 分析结果 */}
      {selectedTags.length > 0 && taggingResults && (
        <Row gutter={[16, 16]}>
          {/* 筛选结果统计 */}
          <Col xs={24} lg={12}>
            <Card 
              title={
                <div className="flex items-center space-x-2">
                  <PieChartOutlined />
                  <span>筛选结果统计</span>
                </div>
              }
              size="small"
            >
              <div className="text-center">
                <div className="mb-4">
                  <Progress
                    type="circle"
                    percent={Math.round((filteredResults.length / taggingResults.results.length) * 100)}
                    format={() => `${filteredResults.length}/${taggingResults.results.length}`}
                    size={120}
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-lg font-semibold">
                    匹配文章: {filteredResults.length} 篇
                  </div>
                  <div className="text-sm text-gray-600">
                    总文章数: {taggingResults.results.length} 篇
                  </div>
                  <div className="text-sm text-gray-600">
                    匹配比例: {Math.round((filteredResults.length / taggingResults.results.length) * 100)}%
                  </div>
                </div>
              </div>
            </Card>
          </Col>

          {/* 文件路径复制 */}
          <Col xs={24} lg={12}>
            <Card 
              title={
                <div className="flex items-center space-x-2">
                  <CopyOutlined />
                  <span>文件路径复制</span>
                </div>
              }
              size="small"
            >
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    根目录路径:
                  </label>
                  <Input
                    value={rootDirectory}
                    onChange={(e) => setRootDirectory(e.target.value)}
                    placeholder="输入根目录路径"
                  />
                </div>
                <Button
                  type="primary"
                  icon={<CopyOutlined />}
                  onClick={handleCopyPaths}
                  disabled={filteredResults.length === 0}
                  block
                >
                  复制 {filteredResults.length} 个文件路径
                </Button>
                {filteredResults.length > 0 && (
                  <div className="text-xs text-gray-500">
                    将复制格式: @{rootDirectory}/{selectedTask}/pdfs/文件名.pdf
                  </div>
                )}
                <div className="mt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    目标文件夹路径:
                  </label>
                  <Input
                    value={destinationDirectory}
                    onChange={(e) => setDestinationDirectory(e.target.value)}
                    placeholder="输入目标文件夹路径"
                  />
                </div>
                <Button
                  icon={<CopyOutlined />}
                  onClick={handleCopyFiles}
                  disabled={filteredResults.length === 0}
                  block
                  className="mt-2"
                >
                  复制文件命令
                </Button>
              </div>
            </Card>
          </Col>

          {/* 匹配文章列表 */}
          {filteredResults.length > 0 && (
            <Col xs={24}>
              <Card 
                title={`匹配的文章列表 (${filteredResults.length} 篇)`}
                size="small"
              >
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {filteredResults.map((result, index) => (
                    <div key={index} className="border border-gray-200 rounded-lg p-3">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="font-medium text-gray-900 mb-1">
                            {result.article_title}
                          </div>
                          <div className="text-sm text-gray-600 mb-2">
                            文件: {result.pdf_file}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {result.tags
                              .filter(tag => selectedTags.includes(tag.tag))
                              .map((tag, tagIndex) => (
                                <Tag key={tagIndex} color="blue">
                                  {tag.tag}
                                </Tag>
                              ))
                            }
                          </div>
                        </div>
                        <div className="text-xs text-gray-500 ml-4">
                          处理时间: {result.processing_time.toFixed(1)}s
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </Col>
          )}
        </Row>
      )}

      {loading && (
        <div className="flex justify-center py-8">
          <LoadingSpinner />
        </div>
      )}
    </div>
  );
};

export default AnalyticsPage;

import React, { useState } from 'react';
import { Card, Button, Space, message, Progress, Alert, Statistic, Row, Col } from 'antd';
import { 
  DeleteOutlined, 
  ExportOutlined, 
  ImportOutlined,
  ClearOutlined,
  DatabaseOutlined
} from '@ant-design/icons';
import { ConfirmModal } from '../ui';
import { useTaskStore } from '../../stores/taskStore';

const DataManagementPanel: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const { tasks, batchDeleteTasks } = useTaskStore();

  const handleClearAllData = () => {
    ConfirmModal.confirm({
      title: '清空所有数据',
      content: '此操作将删除所有任务数据，包括任务记录、标签信息和批量标注结果。此操作不可撤销，请谨慎操作！',
      onConfirm: async () => {
        try {
          setLoading(true);
          const taskIds = tasks.map(task => task.id);
          await batchDeleteTasks(taskIds);
          localStorage.clear();
          message.success('所有数据已清空');
        } catch (error) {
          message.error('清空失败：' + (error as Error).message);
        } finally {
          setLoading(false);
        }
      },
    });
  };

  const handleExportData = async () => {
    try {
      setLoading(true);
      
      const exportData = {
        tasks,
        preferences: JSON.parse(localStorage.getItem('user-preferences') || '{}'),
        apiConfig: JSON.parse(localStorage.getItem('api-config') || '{}'),
        exportTime: new Date().toISOString(),
        version: '1.0.0',
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json',
      });
      
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `papertools-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      message.success('数据导出成功');
    } catch (error) {
      message.error('导出失败：' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleImportData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        setLoading(true);
        const text = await file.text();
        const data = JSON.parse(text);
        
        // 验证数据格式
        if (!data.tasks || !Array.isArray(data.tasks)) {
          throw new Error('无效的备份文件格式');
        }

        // 恢复数据
        if (data.preferences) {
          localStorage.setItem('user-preferences', JSON.stringify(data.preferences));
        }
        if (data.apiConfig) {
          localStorage.setItem('api-config', JSON.stringify(data.apiConfig));
        }

        message.success('数据导入成功，请刷新页面');
      } catch (error) {
        message.error('导入失败：' + (error as Error).message);
      } finally {
        setLoading(false);
      }
    };
    input.click();
  };

  const handleClearCache = () => {
    try {
      // 清除缓存但保留重要数据
      const keysToKeep = ['user-preferences', 'api-config'];
      const storage = { ...localStorage };
      
      Object.keys(storage).forEach(key => {
        if (!keysToKeep.includes(key)) {
          localStorage.removeItem(key);
        }
      });

      message.success('缓存已清理');
    } catch (error) {
      message.error('清理失败：' + (error as Error).message);
    }
  };

  const getStorageSize = () => {
    let total = 0;
    for (let key in localStorage) {
      if (localStorage.hasOwnProperty(key)) {
        total += localStorage[key].length + key.length;
      }
    }
    return (total / 1024).toFixed(2); // KB
  };

  return (
    <Card title="数据管理" size="small">
      <div className="space-y-6">
        {/* 数据统计 */}
        <div>
          <h4 className="text-base font-medium mb-3 flex items-center">
            <DatabaseOutlined className="mr-2" />
            数据统计
          </h4>
          <Row gutter={16}>
            <Col span={8}>
              <Card size="small">
                <Statistic
                  title="任务总数"
                  value={tasks.length}
                  valueStyle={{ color: '#1890ff' }}
                />
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small">
                <Statistic
                  title="存储使用"
                  value={getStorageSize()}
                  suffix="KB"
                  valueStyle={{ color: '#52c41a' }}
                />
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small">
                <Statistic
                  title="标签会话"
                  value={tasks.reduce((sum, task) => sum + task.tag_sessions.length, 0)}
                  valueStyle={{ color: '#faad14' }}
                />
              </Card>
            </Col>
          </Row>
        </div>

        {/* 数据备份与恢复 */}
        <div>
          <h4 className="text-base font-medium mb-3">数据备份与恢复</h4>
          <Alert
            message="建议定期备份数据"
            description="备份文件包含所有任务数据、用户设置和配置信息，可用于数据恢复或迁移。"
            type="info"
            showIcon
            className="mb-4"
          />
          
          <Space>
            <Button 
              icon={<ExportOutlined />}
              onClick={handleExportData}
              loading={loading}
            >
              导出数据
            </Button>
            <Button 
              icon={<ImportOutlined />}
              onClick={handleImportData}
              loading={loading}
            >
              导入数据
            </Button>
          </Space>
        </div>

        {/* 数据清理 */}
        <div>
          <h4 className="text-base font-medium mb-3">数据清理</h4>
          <Alert
            message="危险操作"
            description="以下操作可能导致数据丢失，请谨慎操作。建议在执行前先备份数据。"
            type="warning"
            showIcon
            className="mb-4"
          />
          
          <Space>
            <Button 
              icon={<ClearOutlined />}
              onClick={handleClearCache}
            >
              清理缓存
            </Button>
            <Button 
              danger
              icon={<DeleteOutlined />}
              onClick={handleClearAllData}
              loading={loading}
            >
              清空所有数据
            </Button>
          </Space>
        </div>
      </div>
    </Card>
  );
};

export default DataManagementPanel;

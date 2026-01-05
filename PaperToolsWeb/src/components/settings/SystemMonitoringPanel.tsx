import React, { useState, useEffect } from 'react';
import { Card, Row, Col, Statistic, Progress, Alert, Button, Space } from 'antd';
import { 
  MonitorOutlined,
  ReloadOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  CloseCircleOutlined
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import type { SystemMetrics, HealthCheck } from '../../services/types';

const SystemMonitoringPanel: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [health, setHealth] = useState<HealthCheck | null>(null);
  const [loading, setLoading] = useState(false);

  // 模拟系统指标数据
  const generateMockMetrics = (): SystemMetrics => ({
    cpu: Math.random() * 100,
    memory: Math.random() * 100,
    disk: Math.random() * 100,
    network: {
      incoming: Math.random() * 1000,
      outgoing: Math.random() * 500,
    },
    activeConnections: Math.floor(Math.random() * 50),
    queueSize: Math.floor(Math.random() * 20),
    timestamp: new Date().toISOString(),
  });

  const generateMockHealth = (): HealthCheck => ({
    status: Math.random() > 0.8 ? 'degraded' : 'healthy',
    services: {
      database: Math.random() > 0.9 ? 'down' : 'up',
      redis: Math.random() > 0.95 ? 'down' : 'up',
      websocket: Math.random() > 0.9 ? 'down' : 'up',
      llm_api: Math.random() > 0.85 ? 'down' : 'up',
    },
    uptime: Math.floor(Math.random() * 86400 * 30), // 30天内的秒数
    version: '2.0.0',
    timestamp: new Date().toISOString(),
  });

  const fetchSystemData = async () => {
    setLoading(true);
    try {
      // 模拟API调用
      await new Promise(resolve => setTimeout(resolve, 1000));
      setMetrics(generateMockMetrics());
      setHealth(generateMockHealth());
    } catch (error) {
      console.error('Failed to fetch system data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSystemData();
    const interval = setInterval(fetchSystemData, 30000); // 30秒刷新
    return () => clearInterval(interval);
  }, []);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
      case 'up':
        return <CheckCircleOutlined style={{ color: '#52c41a' }} />;
      case 'degraded':
        return <ExclamationCircleOutlined style={{ color: '#faad14' }} />;
      case 'unhealthy':
      case 'down':
        return <CloseCircleOutlined style={{ color: '#ff4d4f' }} />;
      default:
        return <ExclamationCircleOutlined style={{ color: '#d9d9d9' }} />;
    }
  };

  const getProgressColor = (value: number) => {
    if (value < 50) return '#52c41a';
    if (value < 80) return '#faad14';
    return '#ff4d4f';
  };

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days}天 ${hours}小时 ${minutes}分钟`;
  };

  // CPU使用率趋势图配置
  const cpuChartOption = {
    title: {
      text: 'CPU使用率趋势',
      textStyle: { fontSize: 14 },
    },
    tooltip: {
      trigger: 'axis',
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 10 }, (_, i) => `${i + 1}分钟前`),
    },
    yAxis: {
      type: 'value',
      max: 100,
      axisLabel: {
        formatter: '{value}%',
      },
    },
    series: [
      {
        data: Array.from({ length: 10 }, () => Math.random() * 100),
        type: 'line',
        smooth: true,
        areaStyle: {},
      },
    ],
  };

  return (
    <Card title="系统监控" size="small">
      <div className="space-y-6">
        {/* 刷新按钮 */}
        <div className="flex justify-between items-center">
          <h4 className="text-base font-medium flex items-center">
            <MonitorOutlined className="mr-2" />
            实时监控
          </h4>
          <Button 
            icon={<ReloadOutlined />}
            onClick={fetchSystemData}
            loading={loading}
            size="small"
          >
            刷新
          </Button>
        </div>

        {/* 系统健康状态 */}
        {health && (
          <div>
            <Alert
              message={
                <div className="flex items-center">
                  {getStatusIcon(health.status)}
                  <span className="ml-2">
                    系统状态: {health.status === 'healthy' ? '正常' : health.status === 'degraded' ? '降级' : '异常'}
                  </span>
                </div>
              }
              description={`运行时间: ${formatUptime(health.uptime)} | 版本: ${health.version}`}
              type={health.status === 'healthy' ? 'success' : health.status === 'degraded' ? 'warning' : 'error'}
              showIcon={false}
              className="mb-4"
            />

            <Row gutter={16} className="mb-4">
              <Col span={6}>
                <Card size="small">
                  <div className="flex items-center justify-between">
                    <span>数据库</span>
                    {getStatusIcon(health.services.database)}
                  </div>
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <div className="flex items-center justify-between">
                    <span>缓存</span>
                    {getStatusIcon(health.services.redis)}
                  </div>
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <div className="flex items-center justify-between">
                    <span>WebSocket</span>
                    {getStatusIcon(health.services.websocket)}
                  </div>
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <div className="flex items-center justify-between">
                    <span>LLM API</span>
                    {getStatusIcon(health.services.llm_api)}
                  </div>
                </Card>
              </Col>
            </Row>
          </div>
        )}

        {/* 系统指标 */}
        {metrics && (
          <div>
            <h4 className="text-base font-medium mb-3">系统指标</h4>
            <Row gutter={16} className="mb-4">
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="CPU使用率"
                    value={metrics.cpu.toFixed(1)}
                    suffix="%"
                    valueStyle={{ color: getProgressColor(metrics.cpu) }}
                  />
                  <Progress 
                    percent={metrics.cpu} 
                    strokeColor={getProgressColor(metrics.cpu)}
                    showInfo={false}
                    size="small"
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="内存使用率"
                    value={metrics.memory.toFixed(1)}
                    suffix="%"
                    valueStyle={{ color: getProgressColor(metrics.memory) }}
                  />
                  <Progress 
                    percent={metrics.memory} 
                    strokeColor={getProgressColor(metrics.memory)}
                    showInfo={false}
                    size="small"
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="磁盘使用率"
                    value={metrics.disk.toFixed(1)}
                    suffix="%"
                    valueStyle={{ color: getProgressColor(metrics.disk) }}
                  />
                  <Progress 
                    percent={metrics.disk} 
                    strokeColor={getProgressColor(metrics.disk)}
                    showInfo={false}
                    size="small"
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="活跃连接"
                    value={metrics.activeConnections}
                    valueStyle={{ color: '#1890ff' }}
                  />
                  <div className="text-xs text-gray-500 mt-1">
                    队列: {metrics.queueSize}
                  </div>
                </Card>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={12}>
                <Card size="small" title="网络流量">
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>入站:</span>
                      <span>{metrics.network.incoming.toFixed(1)} KB/s</span>
                    </div>
                    <div className="flex justify-between">
                      <span>出站:</span>
                      <span>{metrics.network.outgoing.toFixed(1)} KB/s</span>
                    </div>
                  </div>
                </Card>
              </Col>
              <Col span={12}>
                <Card size="small">
                  <ReactECharts 
                    option={cpuChartOption} 
                    style={{ height: '200px' }}
                    opts={{ renderer: 'canvas' }}
                  />
                </Card>
              </Col>
            </Row>
          </div>
        )}
      </div>
    </Card>
  );
};

export default SystemMonitoringPanel;

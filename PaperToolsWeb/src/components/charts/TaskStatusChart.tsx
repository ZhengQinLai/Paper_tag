import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from 'antd';
import type { Task } from '../../services/types';

interface TaskStatusChartProps {
  tasks: Task[];
  title?: string;
  height?: number;
}

const TaskStatusChart: React.FC<TaskStatusChartProps> = ({
  tasks,
  title = '任务状态分布',
  height = 300,
}) => {
  const statusData = React.useMemo(() => {
    const statusCount = {
      pending: 0,
      running: 0,
      completed: 0,
      failed: 0,
    };

    tasks.forEach(task => {
      statusCount[task.status]++;
    });

    return [
      { value: statusCount.pending, name: '等待中', itemStyle: { color: '#faad14' } },
      { value: statusCount.running, name: '运行中', itemStyle: { color: '#1890ff' } },
      { value: statusCount.completed, name: '已完成', itemStyle: { color: '#52c41a' } },
      { value: statusCount.failed, name: '失败', itemStyle: { color: '#ff4d4f' } },
    ].filter(item => item.value > 0);
  }, [tasks]);

  const option = {
    title: {
      text: title,
      left: 'center',
      textStyle: {
        fontSize: 16,
        fontWeight: 'bold',
      },
    },
    tooltip: {
      trigger: 'item',
      formatter: '{a} <br/>{b}: {c} ({d}%)',
    },
    legend: {
      orient: 'vertical',
      left: 'left',
      data: statusData.map(item => item.name),
    },
    series: [
      {
        name: '任务状态',
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['60%', '50%'],
        avoidLabelOverlap: false,
        label: {
          show: false,
          position: 'center',
        },
        emphasis: {
          label: {
            show: true,
            fontSize: '18',
            fontWeight: 'bold',
          },
        },
        labelLine: {
          show: false,
        },
        data: statusData,
      },
    ],
  };

  return (
    <Card>
      <ReactECharts 
        option={option} 
        style={{ height: `${height}px` }}
        opts={{ renderer: 'canvas' }}
      />
    </Card>
  );
};

export default TaskStatusChart;

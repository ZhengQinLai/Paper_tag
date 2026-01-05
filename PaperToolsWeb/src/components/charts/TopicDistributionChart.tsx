import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from 'antd';
import type { TagFrequencyData } from '../../services/types';

interface TopicDistributionChartProps {
  data: TagFrequencyData[];
  title?: string;
  height?: number;
}

const TopicDistributionChart: React.FC<TopicDistributionChartProps> = ({
  data,
  title = '主题分布',
  height = 400,
}) => {
  const chartData = data.map(item => ({
    value: item.frequency,
    name: item.tag,
  }));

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
      type: 'scroll',
      orient: 'vertical',
      right: 10,
      top: 20,
      bottom: 20,
      data: chartData.map(item => item.name),
    },
    series: [
      {
        name: '主题分布',
        type: 'pie',
        radius: ['30%', '60%'],
        center: ['40%', '50%'],
        data: chartData,
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowOffsetX: 0,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
          },
        },
        label: {
          show: true,
          formatter: '{b}: {d}%',
        },
        labelLine: {
          show: true,
        },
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

export default TopicDistributionChart;

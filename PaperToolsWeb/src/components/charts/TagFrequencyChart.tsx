import React from 'react';
import ReactECharts from 'echarts-for-react';
import * as echarts from 'echarts';
import { Card } from 'antd';
import type { TagFrequencyData } from '../../services/types';

interface TagFrequencyChartProps {
  data: TagFrequencyData[];
  title?: string;
  height?: number;
}

const TagFrequencyChart: React.FC<TagFrequencyChartProps> = ({
  data,
  title = '标签频率分析',
  height = 400,
}) => {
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
      trigger: 'axis',
      axisPointer: {
        type: 'shadow',
      },
      formatter: (params: any) => {
        const item = params[0];
        return `${item.name}<br/>频率: ${item.value}<br/>会话数: ${data[item.dataIndex]?.sessions?.length || 0}`;
      },
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: data.map(item => item.tag),
      axisLabel: {
        rotate: 45,
        interval: 0,
      },
    },
    yAxis: {
      type: 'value',
      name: '频率',
    },
    series: [
      {
        name: '标签频率',
        type: 'bar',
        data: data.map(item => ({
          value: item.frequency,
          itemStyle: {
            color: echarts.graphic?.LinearGradient 
              ? new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: '#83bff6' },
                  { offset: 0.5, color: '#188df0' },
                  { offset: 1, color: '#188df0' },
                ])
              : '#188df0',
          },
        })),
        emphasis: {
          itemStyle: {
            color: echarts.graphic?.LinearGradient
              ? new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: '#2378f7' },
                  { offset: 0.7, color: '#2378f7' },
                  { offset: 1, color: '#83bff6' },
                ])
              : '#2378f7',
          },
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

export default TagFrequencyChart;

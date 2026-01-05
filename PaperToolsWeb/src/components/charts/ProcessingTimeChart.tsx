import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from 'antd';
import type { ProcessingTimeData } from '../../services/types';
import { format } from 'date-fns';

interface ProcessingTimeChartProps {
  data: ProcessingTimeData[];
  title?: string;
  height?: number;
}

const ProcessingTimeChart: React.FC<ProcessingTimeChartProps> = ({
  data,
  title = '处理时间分析',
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
      formatter: (params: any) => {
        const item = params[0];
        const dataItem = data[item.dataIndex];
        return `
          ${dataItem.task_title}<br/>
          爬取时间: ${dataItem.scraping_time}分钟<br/>
          标签生成: ${dataItem.tag_generation_time}分钟<br/>
          批量标注: ${dataItem.batch_tagging_time}分钟<br/>
          总时间: ${dataItem.total_time}分钟
        `;
      },
    },
    legend: {
      data: ['爬取时间', '标签生成时间', '批量标注时间'],
      top: '10%',
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '20%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: data.map(item => format(new Date(item.timestamp), 'MM-dd')),
    },
    yAxis: {
      type: 'value',
      name: '时间 (分钟)',
    },
    series: [
      {
        name: '爬取时间',
        type: 'bar',
        stack: 'total',
        data: data.map(item => item.scraping_time),
        itemStyle: { color: '#1890ff' },
      },
      {
        name: '标签生成时间',
        type: 'bar',
        stack: 'total',
        data: data.map(item => item.tag_generation_time),
        itemStyle: { color: '#52c41a' },
      },
      {
        name: '批量标注时间',
        type: 'bar',
        stack: 'total',
        data: data.map(item => item.batch_tagging_time),
        itemStyle: { color: '#faad14' },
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

export default ProcessingTimeChart;

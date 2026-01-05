import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from 'antd';
import type { TagCooccurrenceData } from '../../services/types';

interface TagCooccurrenceMatrixProps {
  data: TagCooccurrenceData[];
  title?: string;
  height?: number;
}

const TagCooccurrenceMatrix: React.FC<TagCooccurrenceMatrixProps> = ({
  data,
  title = '标签共现矩阵',
  height = 400,
}) => {
  const { tags, matrix, maxValue } = React.useMemo(() => {
    // 获取所有唯一标签
    const tagSet = new Set<string>();
    data.forEach(item => {
      tagSet.add(item.tag1);
      tagSet.add(item.tag2);
    });
    const tags = Array.from(tagSet);

    // 创建共现矩阵
    const matrix: number[][] = [];
    const maxValue = Math.max(...data.map(item => item.cooccurrence));

    // 转换为热力图数据格式
    const heatmapData: [number, number, number][] = [];
    
    data.forEach(item => {
      const x = tags.indexOf(item.tag1);
      const y = tags.indexOf(item.tag2);
      if (x !== -1 && y !== -1) {
        heatmapData.push([x, y, item.cooccurrence]);
        // 添加对称数据
        if (x !== y) {
          heatmapData.push([y, x, item.cooccurrence]);
        }
      }
    });

    return { tags, matrix: heatmapData, maxValue };
  }, [data]);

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
      position: 'top',
      formatter: (params: any) => {
        const [x, y, value] = params.data;
        return `${tags[x]} & ${tags[y]}<br/>共现次数: ${value}`;
      },
    },
    grid: {
      height: '50%',
      top: '10%',
    },
    xAxis: {
      type: 'category',
      data: tags,
      splitArea: {
        show: true,
      },
      axisLabel: {
        rotate: 45,
        interval: 0,
      },
    },
    yAxis: {
      type: 'category',
      data: tags,
      splitArea: {
        show: true,
      },
    },
    visualMap: {
      min: 0,
      max: maxValue,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: '15%',
      inRange: {
        color: ['#313695', '#4575b4', '#74add1', '#abd9e9', '#e0f3f8', '#ffffcc', '#fee090', '#fdae61', '#f46d43', '#d73027', '#a50026'],
      },
    },
    series: [
      {
        name: '标签共现',
        type: 'heatmap',
        data: matrix,
        label: {
          show: true,
          formatter: (params: any) => params.data[2],
        },
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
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

export default TagCooccurrenceMatrix;

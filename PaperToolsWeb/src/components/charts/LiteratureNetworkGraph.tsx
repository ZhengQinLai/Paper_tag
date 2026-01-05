import React from 'react';
import { Card } from 'antd';
import type { NetworkData } from '../../services/types';

interface LiteratureNetworkGraphProps {
  data: NetworkData;
  title?: string;
  height?: number;
}

const LiteratureNetworkGraph: React.FC<LiteratureNetworkGraphProps> = ({
  data,
  title = '文献关系网络',
  height = 500,
}) => {
  return (
    <Card title={title}>
      <div 
        className="flex items-center justify-center bg-gray-50 rounded-lg"
        style={{ height: `${height}px` }}
      >
        <div className="text-center text-gray-500">
          <div className="text-lg mb-2">🔗</div>
          <div>网络图组件开发中...</div>
          <div className="text-sm mt-2">
            节点数: {data.nodes.length} | 边数: {data.edges.length}
          </div>
        </div>
      </div>
    </Card>
  );
};

export default LiteratureNetworkGraph;

import React from 'react';
import { Card, Select, DatePicker, Button, Space, Tag } from 'antd';
import { FilterOutlined, ClearOutlined } from '@ant-design/icons';
import type { TaskFilters, TaskStatus } from '../../services/types';
import type { Dayjs } from 'dayjs';

const { RangePicker } = DatePicker;
const { Option } = Select;

interface FilterPanelProps {
  filters: TaskFilters;
  onFiltersChange: (filters: Partial<TaskFilters>) => void;
  onClearFilters: () => void;
  availableTags?: string[];
  collapsed?: boolean;
}

type DateRange = [Dayjs | null, Dayjs | null] | null;

const FilterPanel: React.FC<FilterPanelProps> = ({
  filters,
  onFiltersChange,
  onClearFilters,
  availableTags = [],
  collapsed = false,
}) => {
  const statusOptions = [
    { value: 'pending', label: '等待中', color: 'orange' },
    { value: 'running', label: '运行中', color: 'blue' },
    { value: 'completed', label: '已完成', color: 'green' },
    { value: 'failed', label: '失败', color: 'red' },
  ];

  const hasActiveFilters = 
    filters.status.length > 0 ||
    filters.dateRange !== null ||
    filters.tags.length > 0 ||
    filters.searchQuery.length > 0;

  if (collapsed) {
    return (
      <div className="flex items-center space-x-2">
        <FilterOutlined className="text-gray-400" />
        <span className="text-sm text-gray-600">
          {hasActiveFilters ? '已应用筛选' : '无筛选'}
        </span>
        {hasActiveFilters && (
          <Button 
            type="link" 
            size="small" 
            icon={<ClearOutlined />}
            onClick={onClearFilters}
          >
            清除
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card 
      title={
        <div className="flex items-center space-x-2">
          <FilterOutlined />
          <span>筛选条件</span>
          {hasActiveFilters && (
            <Tag color="blue" className="ml-2">
              {[
                filters.status.length > 0 && `状态(${filters.status.length})`,
                filters.dateRange && '日期范围',
                filters.tags.length > 0 && `标签(${filters.tags.length})`,
                filters.searchQuery && '搜索'
              ].filter(Boolean).join(', ')}
            </Tag>
          )}
        </div>
      }
      extra={
        hasActiveFilters && (
          <Button 
            type="link" 
            icon={<ClearOutlined />}
            onClick={onClearFilters}
          >
            清除所有筛选
          </Button>
        )
      }
      size="small"
    >
      <Space direction="vertical" className="w-full" size="middle">
        {/* 状态筛选 */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            任务状态
          </label>
          <Select
            mode="multiple"
            placeholder="选择状态"
            value={filters.status}
            onChange={(value) => onFiltersChange({ status: value })}
            className="w-full"
            allowClear
          >
            {statusOptions.map((option) => (
              <Option key={option.value} value={option.value}>
                <Tag color={option.color} className="mr-1">
                  {option.label}
                </Tag>
              </Option>
            ))}
          </Select>
        </div>

        {/* 日期范围筛选 */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            创建时间
          </label>
          <RangePicker
            value={filters.dateRange as DateRange}
            onChange={(dates) => onFiltersChange({ dateRange: dates as [Date, Date] | null })}
            className="w-full"
            placeholder={['开始日期', '结束日期']}
          />
        </div>

        {/* 标签筛选 */}
        {availableTags.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              标签
            </label>
            <Select
              mode="multiple"
              placeholder="选择标签"
              value={filters.tags}
              onChange={(value) => onFiltersChange({ tags: value })}
              className="w-full"
              allowClear
              showSearch
              filterOption={(input, option) =>
                option?.children?.toString().toLowerCase().includes(input.toLowerCase()) || false
              }
            >
              {availableTags.map((tag) => (
                <Option key={tag} value={tag}>
                  {tag}
                </Option>
              ))}
            </Select>
          </div>
        )}
      </Space>
    </Card>
  );
};

export default FilterPanel;

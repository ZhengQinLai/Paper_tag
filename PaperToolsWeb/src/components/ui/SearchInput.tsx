import React, { useState, useCallback } from 'react';
import { Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { debounce } from 'lodash-es';

interface SearchInputProps {
  placeholder?: string;
  onSearch?: (value: string) => void;
  onClear?: () => void;
  defaultValue?: string;
  allowClear?: boolean;
  size?: 'small' | 'middle' | 'large';
  debounceMs?: number;
}

const SearchInput: React.FC<SearchInputProps> = ({
  placeholder = '搜索...',
  onSearch,
  onClear,
  defaultValue = '',
  allowClear = true,
  size = 'middle',
  debounceMs = 300,
}) => {
  const [value, setValue] = useState(defaultValue);

  // 防抖搜索
  const debouncedSearch = useCallback(
    debounce((searchValue: string) => {
      onSearch?.(searchValue);
    }, debounceMs),
    [onSearch, debounceMs]
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setValue(newValue);
    debouncedSearch(newValue);
  };

  const handleClear = () => {
    setValue('');
    onClear?.();
    onSearch?.('');
  };

  return (
    <Input
      prefix={<SearchOutlined className="text-gray-400" />}
      placeholder={placeholder}
      value={value}
      onChange={handleChange}
      onClear={handleClear}
      allowClear={allowClear}
      size={size}
      className="max-w-md"
    />
  );
};

export default SearchInput;

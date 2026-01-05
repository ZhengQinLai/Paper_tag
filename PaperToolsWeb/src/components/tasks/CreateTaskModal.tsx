import React, { useState } from 'react';
import { Modal, Form, Input, Button, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useTaskStore } from '../../stores/taskStore';

interface CreateTaskModalProps {
  visible: boolean;
  onClose: () => void;
}

const CreateTaskModal: React.FC<CreateTaskModalProps> = ({ visible, onClose }) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const { createTask } = useTaskStore();

  const handleSubmit = async (values: { title: string }) => {
    try {
      setLoading(true);
      await createTask(values.title);
      message.success('任务创建成功！');
      form.resetFields();
      onClose();
    } catch (error) {
      message.error('任务创建失败：' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    form.resetFields();
    onClose();
  };

  return (
    <Modal
      title={
        <div className="flex items-center space-x-2">
          <PlusOutlined />
          <span>创建新任务</span>
        </div>
      }
      open={visible}
      onCancel={handleCancel}
      footer={null}
      width={500}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        className="mt-4"
      >
        <Form.Item
          name="title"
          label="文章标题"
          rules={[
            { required: true, message: '请输入文章标题' },
            { min: 2, message: '标题至少需要2个字符' },
            { max: 200, message: '标题不能超过200个字符' },
          ]}
        >
          <Input.TextArea
            placeholder="请输入要处理的文章标题，例如：Attention Is All You Need"
            rows={3}
            showCount
            maxLength={200}
          />
        </Form.Item>

        <div className="bg-blue-50 p-3 rounded-lg mb-4">
          <div className="text-sm text-blue-800">
            <div className="font-medium mb-1">提示：</div>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>请输入准确的文章标题，系统将自动搜索并下载相关文献</li>
              <li>支持中英文标题，建议使用原始论文标题</li>
              <li>任务创建后将自动开始文献爬取过程</li>
            </ul>
          </div>
        </div>

        <Form.Item className="mb-0">
          <div className="flex justify-end space-x-2">
            <Button onClick={handleCancel}>
              取消
            </Button>
            <Button 
              type="primary" 
              htmlType="submit" 
              loading={loading}
              icon={<PlusOutlined />}
            >
              创建任务
            </Button>
          </div>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default CreateTaskModal;

import React from 'react';
import { Modal } from 'antd';
import { ExclamationCircleOutlined } from '@ant-design/icons';

interface ConfirmModalProps {
  title?: string;
  content?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
  type?: 'info' | 'success' | 'error' | 'warning' | 'confirm';
}

const ConfirmModal = {
  show: ({
    title = '确认操作',
    content = '您确定要执行此操作吗？',
    onConfirm,
    onCancel,
    confirmText = '确定',
    cancelText = '取消',
    type = 'confirm',
  }: ConfirmModalProps) => {
    const config = {
      title,
      content,
      onOk: onConfirm,
      onCancel,
      okText: confirmText,
      cancelText,
      icon: <ExclamationCircleOutlined />,
    };

    switch (type) {
      case 'info':
        return Modal.info(config);
      case 'success':
        return Modal.success(config);
      case 'error':
        return Modal.error(config);
      case 'warning':
        return Modal.warning(config);
      default:
        return Modal.confirm(config);
    }
  },

  confirm: (props: ConfirmModalProps) => ConfirmModal.show({ ...props, type: 'confirm' }),
  info: (props: ConfirmModalProps) => ConfirmModal.show({ ...props, type: 'info' }),
  success: (props: ConfirmModalProps) => ConfirmModal.show({ ...props, type: 'success' }),
  error: (props: ConfirmModalProps) => ConfirmModal.show({ ...props, type: 'error' }),
  warning: (props: ConfirmModalProps) => ConfirmModal.show({ ...props, type: 'warning' }),
};

export default ConfirmModal;

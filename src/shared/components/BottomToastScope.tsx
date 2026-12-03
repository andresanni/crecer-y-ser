import type { ReactNode } from 'react';
import { App as AntdApp } from 'antd';
import { Outlet } from 'react-router-dom';
import styles from './BottomToastScope.module.css';

interface BottomToastScopeProps {
  children?: ReactNode;
}

const BOTTOM_MESSAGE_CONFIG = {
  maxCount: 2,
  classNames: {
    list: styles.bottomToastList,
  },
};

export function BottomToastScope({ children }: BottomToastScopeProps) {
  return (
    <AntdApp message={BOTTOM_MESSAGE_CONFIG}>
      {children ?? <Outlet />}
    </AntdApp>
  );
}

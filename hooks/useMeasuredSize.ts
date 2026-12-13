import type { LayoutChangeEvent } from 'react-native';

import { useCallback, useState } from 'react';

export type MeasuredSize = {
  width: number;
  height: number;
};

const EMPTY_SIZE: MeasuredSize = { width: 0, height: 0 };

export function useMeasuredSize(): {
  size: MeasuredSize;
  handleLayout: (event: LayoutChangeEvent) => void;
} {
  const [size, setSize] = useState(EMPTY_SIZE);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;

    setSize((current) =>
      current.width === width && current.height === height ? current : { width, height },
    );
  }, []);

  return { size, handleLayout };
}

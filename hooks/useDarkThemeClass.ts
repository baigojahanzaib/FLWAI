import { useEffect } from 'react';

export const useDarkThemeClass = (enabled: boolean) => {
  useEffect(() => {
    if (enabled) {
      document.documentElement.classList.add('dark');
      return;
    }
    document.documentElement.classList.remove('dark');
  }, [enabled]);
};

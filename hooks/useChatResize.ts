import { useCallback, useEffect, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';

interface UseChatResizeOptions {
  initialWidth?: number;
  maxViewportPercent?: number;
  minWidth?: number;
}

export const useChatResize = (options: UseChatResizeOptions = {}) => {
  const {
    initialWidth = 420,
    maxViewportPercent = 0.35,
    minWidth = 260,
  } = options;

  const [chatWidth, setChatWidth] = useState(initialWidth);
  const [isChatResizing, setIsChatResizing] = useState(false);

  const clampChatWidth = useCallback((width: number) => {
    const maxWidth = Math.floor(window.innerWidth * maxViewportPercent);
    const effectiveMin = Math.min(minWidth, maxWidth);
    return Math.min(maxWidth, Math.max(effectiveMin, width));
  }, [maxViewportPercent, minWidth]);

  useEffect(() => {
    const handleWindowResize = () => {
      setChatWidth(prev => clampChatWidth(prev));
    };

    handleWindowResize();
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [clampChatWidth]);

  useEffect(() => {
    if (!isChatResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      setChatWidth(clampChatWidth(e.clientX));
    };
    const handleMouseUp = () => setIsChatResizing(false);

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isChatResizing, clampChatWidth]);

  const startChatResize = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsChatResizing(true);
  }, []);

  const normalizeChatWidth = useCallback(() => {
    setChatWidth(prev => clampChatWidth(prev));
  }, [clampChatWidth]);

  return {
    chatWidth,
    isChatResizing,
    startChatResize,
    normalizeChatWidth,
  };
};

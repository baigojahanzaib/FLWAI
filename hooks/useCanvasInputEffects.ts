import { useEffect } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { ToolType } from '../components/Toolbar';
import type { Viewport } from '../types';

interface UseCanvasInputEffectsParams {
  canvasRef: RefObject<HTMLDivElement | null>;
  setSpacePressed: Dispatch<SetStateAction<boolean>>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  setActiveTool: Dispatch<SetStateAction<ToolType>>;
  setIsPanning: Dispatch<SetStateAction<boolean>>;
}

export const useCanvasInputEffects = ({
  canvasRef,
  setSpacePressed,
  setViewport,
  setActiveTool,
  setIsPanning,
}: UseCanvasInputEffectsParams) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName;
      const isTextInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (e.code === 'Space' && !e.repeat && !isTextInput) {
        setSpacePressed(true);
      }
      if (e.ctrlKey) {
        if (e.key === '=' || e.key === '+' || e.key === '-') {
          e.preventDefault();
          const delta = (e.key === '-' ? -1 : 1) * 0.2;
          setViewport(prev => ({
            ...prev,
            zoom: Math.max(0.1, Math.min(5, prev.zoom + delta)),
          }));
        }
        if (e.key === '0') {
          e.preventDefault();
          setViewport(prev => ({ ...prev, zoom: 1 }));
        }
      }
      if (!e.repeat && !isTextInput) {
        if (e.key.toLowerCase() === 'v') setActiveTool('select');
        if (e.key.toLowerCase() === 'h') setActiveTool('pan');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
        setIsPanning(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [setActiveTool, setIsPanning, setSpacePressed, setViewport]);

  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey) {
        const zoomFactor = -e.deltaY * 0.001;
        setViewport(prev => ({
          ...prev,
          zoom: Math.max(0.1, Math.min(5, prev.zoom + zoomFactor)),
        }));
      } else {
        setViewport(prev => ({
          ...prev,
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, [canvasRef, setViewport]);
};

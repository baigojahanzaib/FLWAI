import { useCallback, useEffect, useState } from 'react';

type AiStudioBridge = {
  hasSelectedApiKey?: () => Promise<boolean>;
  openSelectKey?: () => Promise<void>;
};

type AiStudioWindow = Window & {
  aistudio?: AiStudioBridge;
};

const getAiStudioBridge = (): AiStudioBridge | undefined => {
  return (window as AiStudioWindow).aistudio;
};

export const useApiKey = () => {
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);

  useEffect(() => {
    const checkKey = async () => {
      const bridge = getAiStudioBridge();
      if (bridge?.hasSelectedApiKey) {
        const has = await bridge.hasSelectedApiKey();
        setHasApiKey(has);
        return;
      }
      // Allow local dev/testing where the host bridge is unavailable.
      setHasApiKey(true);
    };
    checkKey();
  }, []);

  const selectApiKey = useCallback(async () => {
    const bridge = getAiStudioBridge();
    if (!bridge?.openSelectKey) return;
    await bridge.openSelectKey();
    setHasApiKey(true);
  }, []);

  return { hasApiKey, setHasApiKey, selectApiKey };
};

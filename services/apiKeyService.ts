
const API_KEY_STORAGE_KEY = 'gemini_api_key';

export const getStoredApiKey = (): string | null => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(API_KEY_STORAGE_KEY);
};

export const setStoredApiKey = (key: string) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(API_KEY_STORAGE_KEY, key);
};

export const removeStoredApiKey = () => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(API_KEY_STORAGE_KEY);
};

export const getEffectiveApiKey = (): string | undefined => {
    const stored = getStoredApiKey();
    if (stored) return stored;

    // Fallback to environment variables
    // vite replaces process.env.API_KEY
    return process.env.GEMINI_API_KEY || process.env.API_KEY;
};

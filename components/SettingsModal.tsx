
import React, { useState, useEffect } from 'react';
import { getStoredApiKey, setStoredApiKey, removeStoredApiKey, getEffectiveApiKey } from '../services/apiKeyService';

interface SettingsModalProps {
    onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
    const [apiKey, setApiKey] = useState('');
    const [isUsingEnvKey, setIsUsingEnvKey] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        const stored = getStoredApiKey();
        if (stored) {
            setApiKey(stored);
        } else {
            // If no stored key, check if we are falling back to env
            const effective = getEffectiveApiKey();
            if (effective && effective !== stored) {
                setIsUsingEnvKey(true);
            }
        }
    }, []);

    const handleSave = () => {
        if (apiKey.trim()) {
            setStoredApiKey(apiKey.trim());
            setIsUsingEnvKey(false);
        } else {
            removeStoredApiKey();
            // Re-check env status
            const effective = getEffectiveApiKey();
            setIsUsingEnvKey(!!effective);
        }
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    const handleClear = () => {
        setApiKey('');
        removeStoredApiKey();
        const effective = getEffectiveApiKey();
        setIsUsingEnvKey(!!effective);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
            <div
                className="w-full max-w-md bg-[#1e1e1e] border border-white/10 rounded-2xl p-6 shadow-2xl relative"
                onClick={e => e.stopPropagation()}
            >
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 text-white/40 hover:text-white transition-colors"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>

                <h2 className="text-xl font-bold text-white mb-6">Settings</h2>

                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-white/60 mb-2">Gemini API Key</label>
                        <div className="relative">
                            <input
                                type="password"
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                                placeholder={isUsingEnvKey ? "Using Environment Variable Key" : "Enter your API Key"}
                                className="w-full bg-black/50 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-white/20 focus:outline-none focus:border-accent transition-colors"
                            />
                            {apiKey && (
                                <button onClick={handleClear} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/40 hover:text-white">
                                    Clear
                                </button>
                            )}
                        </div>
                        <p className="text-xs text-white/40 mt-2">
                            {isUsingEnvKey
                                ? "Currently using the API key configured in project environment variables. Enter a key above to override it."
                                : "Enter your personal Gemini API key to use for generation."
                            }
                        </p>
                    </div>

                    <div className="pt-4 flex items-center justify-end gap-3">
                        <button
                            onClick={onClose}
                            className="px-4 py-2 text-sm font-medium text-white/60 hover:text-white transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            className={`px-6 py-2 rounded-lg font-medium text-sm transition-all ${saved
                                    ? 'bg-green-500/20 text-green-400'
                                    : 'bg-accent hover:bg-accent/90 text-white shadow-lg shadow-accent/20'
                                }`}
                        >
                            {saved ? 'Saved!' : 'Save Changes'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;

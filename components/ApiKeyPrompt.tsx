import React from 'react';

interface ApiKeyPromptProps {
    onSelectKey: () => void;
}

const ApiKeyPrompt: React.FC<ApiKeyPromptProps> = ({ onSelectKey }) => {
    const [apiKey, setApiKey] = React.useState('');
    const [error, setError] = React.useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedKey = apiKey.trim();

        if (!trimmedKey) {
            setError('Please enter a valid API key');
            return;
        }

        if (!trimmedKey.startsWith('AIza')) {
            setError('Invalid API key format. Should start with "AIza"');
            return;
        }

        try {
            // Save to local storage
            if (typeof window !== 'undefined') {
                localStorage.setItem('gemini_api_key', trimmedKey);
                onSelectKey();
            }
        } catch (err) {
            setError('Failed to save API key');
        }
    };

    return (
        <div className="flex w-screen h-screen bg-black items-center justify-center text-white font-sans animate-in fade-in duration-500">
            <div className="max-w-md w-full p-8 bg-[#1e1e1e] rounded-3xl border border-white/10 text-center space-y-6 shadow-2xl mx-4">
                <div className="w-16 h-16 bg-accent/20 text-accent rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse-slow">
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                </div>

                <div>
                    <h1 className="text-2xl font-bold tracking-tight mb-2">Welcome to FLW</h1>
                    <p className="text-white/60 text-sm leading-relaxed">
                        To create AI videos with Veo and high-quality images, please enter your Gemini API Key.
                        Your key is stored <strong>locally on your device</strong> and never sent to our servers.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                        <input
                            type="password"
                            value={apiKey}
                            onChange={(e) => {
                                setApiKey(e.target.value);
                                setError('');
                            }}
                            placeholder="Enter your Gemini API Key (AIza...)"
                            className="w-full px-4 py-3 bg-black/50 border border-white/10 rounded-xl text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent transition-all"
                        />
                        {error && <p className="text-red-400 text-xs text-left px-1">{error}</p>}
                    </div>

                    <button
                        type="submit"
                        disabled={!apiKey}
                        className="w-full py-3 px-4 bg-accent hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-medium transition-all shadow-lg shadow-accent/20 hover:scale-[1.02] active:scale-[0.98]"
                    >
                        Connect & Start Creating
                    </button>
                </form>

                <div className="pt-4 border-t border-white/5 space-y-3">
                    <p className="text-xs text-white/40">
                        Don't have a key?
                    </p>
                    <a
                        href="https://aistudio.google.com/app/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-sm text-accent hover:text-accent/80 hover:underline underline-offset-4 transition-colors"
                    >
                        Get a free Gemini API Key
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                    </a>
                </div>
            </div>
        </div>
    );
};

export default ApiKeyPrompt;

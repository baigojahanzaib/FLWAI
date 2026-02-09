import React from 'react';

interface ApiKeyPromptProps {
    onSelectKey: () => void;
}

const ApiKeyPrompt: React.FC<ApiKeyPromptProps> = ({ onSelectKey }) => {
    return (
        <div className="flex w-screen h-screen bg-black items-center justify-center text-white font-sans animate-in fade-in duration-500">
            <div className="max-w-md p-8 bg-[#1e1e1e] rounded-3xl border border-white/10 text-center space-y-6 shadow-2xl">
                <div className="w-16 h-16 bg-accent/20 text-accent rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse-slow">
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                </div>
                <h1 className="text-2xl font-bold tracking-tight">Welcome to FLW</h1>
                <p className="text-white/60 text-sm leading-relaxed">
                    To create AI videos with Veo and high-quality images, you need to connect a paid Google Cloud Project.
                </p>
                <button
                    onClick={onSelectKey}
                    className="w-full py-3 px-4 bg-accent hover:bg-accent/90 text-white rounded-xl font-medium transition-all shadow-lg shadow-accent/20 hover:scale-[1.02] active:scale-[0.98]"
                >
                    Connect API Key
                </button>
                <div className="pt-2">
                    <a
                        href="https://ai.google.dev/gemini-api/docs/billing"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-white/40 hover:text-white underline underline-offset-2 transition-colors"
                    >
                        Learn more about billing requirements
                    </a>
                </div>
            </div>
        </div>
    );
};

export default ApiKeyPrompt;

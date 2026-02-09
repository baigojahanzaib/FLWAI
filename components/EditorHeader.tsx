import React from 'react';
import BrandLogo from './BrandLogo';

interface EditorHeaderProps {
    projectName: string;
    onBack: () => void;
    onNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onNameBlur: () => void;
    onNameKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

const EditorHeader: React.FC<EditorHeaderProps> = ({
    projectName,
    onBack,
    onNameChange,
    onNameBlur,
    onNameKeyDown
}) => {
    return (
        <div className="absolute top-0 left-0 z-50 px-6 py-6 flex items-start pointer-events-none">
            <div className="flex items-center gap-1 pointer-events-auto">
                <button
                    onClick={onBack}
                    className="p-2 rounded-xl text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                    title="Back to Home"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                </button>
                <BrandLogo
                    className="h-9 md:h-9 w-[102px] md:w-[102px] shrink-0"
                    imageClassName="h-full w-auto object-contain object-left"
                    fallbackClassName="text-xl font-bold tracking-tight text-white"
                />
                <div className="h-5 w-px bg-white/15 ml-0.5 mr-1" />
                <input
                    type="text"
                    value={projectName}
                    onChange={onNameChange}
                    onBlur={onNameBlur}
                    onKeyDown={onNameKeyDown}
                    className="bg-transparent outline-none text-base font-semibold text-white/90 focus:text-white placeholder-white/30 min-w-[120px] max-w-[260px] truncate shadow-sm drop-shadow-md"
                    placeholder="Project Name"
                />
            </div>
        </div>
    );
};

export default EditorHeader;

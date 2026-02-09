import React from 'react';
import { NodeData } from '../types';

interface MultiSelectToolbarProps {
    selectedCount: number;
    selectedNodes: NodeData[];
    onArrangeGrid: () => void;
    onAlignLeft: () => void;
    onAlignCenterH: () => void;
    onAlignRight: () => void;
    onAlignTop: () => void;
    onAlignCenterV: () => void;
    onAlignBottom: () => void;
    onDistributeH: () => void;
    onDistributeV: () => void;
}

const IconButton: React.FC<{
    onClick: () => void;
    title: string;
    children: React.ReactNode;
}> = ({ onClick, title, children }) => (
    <button
        onClick={onClick}
        title={title}
        className="p-1.5 rounded-md text-white/50 hover:text-white hover:bg-white/10 active:bg-white/20 active:scale-95 transition-all duration-200"
    >
        {children}
    </button>
);

const Divider = () => <div className="w-px h-4 bg-white/10 mx-1" />;

const MultiSelectToolbar: React.FC<MultiSelectToolbarProps> = ({
    selectedCount,
    onArrangeGrid,
    onAlignLeft,
    onAlignCenterH,
    onAlignRight,
    onAlignTop,
    onAlignCenterV,
    onAlignBottom,
    onDistributeH,
    onDistributeV
}) => {
    if (selectedCount <= 1) return null;

    return (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-4 duration-300 fill-mode-forwards">
            <div className="flex items-center bg-[#1e1e1e]/80 backdrop-blur-xl border border-white/10 shadow-2xl shadow-black/50 rounded-full px-3 py-1.5">
                {/* Selection Count Badge */}
                <div className="flex items-center px-2">
                    <span className="text-[11px] font-semibold text-white/40 tracking-wide uppercase">
                        {selectedCount} Selected
                    </span>
                </div>

                <Divider />

                {/* Grid Arrange */}
                <IconButton onClick={onArrangeGrid} title="Arrange in Grid">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                    </svg>
                </IconButton>

                <Divider />

                {/* Horizontal Alignment */}
                <IconButton onClick={onAlignLeft} title="Align Left">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="3" y="4" width="2" height="16" rx="1" />
                        <rect x="7" y="7" width="10" height="4" rx="1" opacity="0.7" />
                        <rect x="7" y="13" width="14" height="4" rx="1" opacity="0.7" />
                    </svg>
                </IconButton>

                <IconButton onClick={onAlignCenterH} title="Align Center Horizontally">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="11" y="3" width="2" height="18" rx="1" />
                        <rect x="5" y="6" width="14" height="4" rx="1" opacity="0.7" />
                        <rect x="7" y="14" width="10" height="4" rx="1" opacity="0.7" />
                    </svg>
                </IconButton>

                <IconButton onClick={onAlignRight} title="Align Right">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="19" y="4" width="2" height="16" rx="1" />
                        <rect x="7" y="7" width="10" height="4" rx="1" opacity="0.7" />
                        <rect x="3" y="13" width="14" height="4" rx="1" opacity="0.7" />
                    </svg>
                </IconButton>

                <Divider />

                {/* Vertical Alignment */}
                <IconButton onClick={onAlignTop} title="Align Top">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="4" y="3" width="16" height="2" rx="1" />
                        <rect x="6" y="7" width="4" height="10" rx="1" opacity="0.7" />
                        <rect x="14" y="7" width="4" height="14" rx="1" opacity="0.7" />
                    </svg>
                </IconButton>

                <IconButton onClick={onAlignCenterV} title="Align Center Vertically">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="3" y="11" width="18" height="2" rx="1" />
                        <rect x="6" y="5" width="4" height="14" rx="1" opacity="0.7" />
                        <rect x="14" y="7" width="4" height="10" rx="1" opacity="0.7" />
                    </svg>
                </IconButton>

                <IconButton onClick={onAlignBottom} title="Align Bottom">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="4" y="19" width="16" height="2" rx="1" />
                        <rect x="6" y="7" width="4" height="10" rx="1" opacity="0.7" />
                        <rect x="14" y="3" width="4" height="14" rx="1" opacity="0.7" />
                    </svg>
                </IconButton>

                <Divider />

                {/* Distribution */}
                <IconButton onClick={onDistributeH} title="Distribute Horizontally">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M4 4h2v16H4zM18 4h2v16h-2z" opacity="0.4" />
                        <path d="M9 8h2v8H9zM13 8h2v8h-2z" />
                    </svg>
                </IconButton>

                <IconButton onClick={onDistributeV} title="Distribute Vertically">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M4 4v2h16V4zM4 18v2h16v-2z" opacity="0.4" />
                        <path d="M8 9v2h8V9zM8 13v2h8v-2z" />
                    </svg>
                </IconButton>
            </div>
        </div>
    );
};

export default MultiSelectToolbar;

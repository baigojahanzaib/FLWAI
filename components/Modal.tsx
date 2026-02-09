
import React, { useState, useEffect, useRef } from 'react';
import { NodeData, NodeType } from '../types';
import VideoPreview from './VideoPreview';

interface ModalProps {
    data: NodeData | null;
    allNodes?: NodeData[];
    onClose: () => void;
    onSelectNode?: (node: NodeData) => void;
    onRegenerate: (id: string, prompt: string, aspectRatio?: '1:1' | '16:9' | '9:16') => void;
    onUpdate: (id: string, updates: Partial<NodeData>) => void;
}

const Modal: React.FC<ModalProps> = ({ data, allNodes = [], onClose, onSelectNode, onRegenerate, onUpdate }) => {
    const [prompt, setPrompt] = useState("");
    const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '9:16'>('1:1');
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'frames' | 'history'>('frames');
    const [isPreviewHovered, setIsPreviewHovered] = useState(false);

    const inputRef = useRef<HTMLInputElement>(null);

    // Sync state when data opens
    useEffect(() => {
        if (data) {
            setPrompt(data.prompt);
            setAspectRatio(data.aspectRatio || '1:1');
            const history = data.history || [];
            if (history.length > 0) {
                setSelectedVersionId(history[history.length - 1].id);
            } else {
                setSelectedVersionId(null);
            }
            setIsPreviewHovered(false);
        }
    }, [data]);

    if (!data) return null;

    // Determine active view
    const history = data.history || [];
    let activeVersion: { contentUrl?: string; previewImageUrl?: string; prompt: string } = {
        contentUrl: data.contentUrl,
        previewImageUrl: data.previewImageUrl,
        prompt: data.prompt
    };

    if (selectedVersionId) {
        const found = history.find(v => v.id === selectedVersionId);
        if (found) {
            activeVersion = found;
        }
    }
    const shouldLiftVideo = data.type === NodeType.VIDEO && isPreviewHovered;

    // Sync internal prompt when switching history
    useEffect(() => {
        setPrompt(activeVersion.prompt);
    }, [activeVersion.prompt]);

    const toggleRatio = (e: React.MouseEvent) => {
        e.stopPropagation();
        const ratios: ('1:1' | '16:9' | '9:16')[] = ['1:1', '16:9', '9:16'];
        const current = ratios.indexOf(aspectRatio);
        const nextRatio = ratios[(current + 1) % ratios.length];

        // Update local state
        setAspectRatio(nextRatio);

        // Update Node data immediately to reflect changes in the canvas
        let newH = 320;
        if (nextRatio === '16:9') newH = 180;
        if (nextRatio === '9:16') newH = 569;

        onUpdate(data.id, {
            aspectRatio: nextRatio,
            height: newH,
            width: 320
        });
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onRegenerate(data.id, prompt, aspectRatio);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm animate-in fade-in duration-200 p-3 md:p-6" onClick={onClose}>
            <div
                className="bg-[#121212] w-[98vw] max-w-[96rem] h-[88dvh] max-h-[920px] flex shadow-2xl border border-white/10 overflow-hidden rounded-2xl md:rounded-3xl"
                onClick={e => e.stopPropagation()}
            >
                {/* Left Column - Main Content */}
                <div className="flex-1 relative flex flex-col bg-black/50 group min-w-0">

                    {/* Image/Video Container */}
                    <div
                        className={`flex-1 relative overflow-hidden flex items-center justify-center p-4 md:p-6 transition-[padding] duration-300 ${shouldLiftVideo ? 'pb-24 md:pb-28' : ''
                            }`}
                        onMouseEnter={() => setIsPreviewHovered(true)}
                        onMouseLeave={() => setIsPreviewHovered(false)}
                    >
                        {activeVersion.contentUrl ? (
                            data.type === NodeType.VIDEO ? (
                                <VideoPreview
                                    src={activeVersion.contentUrl}
                                    poster={activeVersion.previewImageUrl}
                                    className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl"
                                    controls
                                    autoPlay
                                    loop
                                    muted
                                    preload="metadata"
                                />
                            ) : (
                                <img src={activeVersion.contentUrl} className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl" alt="Content" />
                            )
                        ) : (
                            <div className="text-white/20 text-sm">No content</div>
                        )}
                    </div>

                    {/* Top Overlay: Aspect Ratio */}
                    <div className="absolute top-4 left-4 z-20 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                        <button
                            onClick={toggleRatio}
                            className="px-3 py-1.5 rounded-md bg-black/60 hover:bg-black/80 backdrop-blur-md text-xs font-mono text-white/90 border border-white/10 shadow-sm transition-colors"
                            title="Toggle Aspect Ratio"
                        >
                            {aspectRatio}
                        </button>
                    </div>

                    {/* Bottom Overlay: Prompt Input */}
                    <div className="absolute bottom-0 left-0 right-0 p-6 pt-20 bg-gradient-to-t from-black/95 via-black/80 to-transparent z-20 flex flex-col gap-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300 pointer-events-none group-hover:pointer-events-auto focus-within:pointer-events-auto">
                        <div className="relative flex gap-4 items-center w-full max-w-4xl mx-auto pointer-events-auto">
                            <input
                                ref={inputRef}
                                type="text"
                                value={prompt}
                                onChange={(e) => setPrompt(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Describe what you want..."
                                className="flex-1 bg-transparent text-lg text-white placeholder-white/40 outline-none border-none focus:ring-0 transition-colors font-medium"
                            />
                            <button
                                onClick={() => onRegenerate(data.id, prompt, aspectRatio)}
                                className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-lg shrink-0"
                            >
                                <svg className="w-5 h-5 ml-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 12h14M12 5l7 7-7 7" /></svg>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Right Column - Sidebar */}
                <div className="w-[260px] md:w-[280px] flex flex-col bg-[#181818] border-l border-white/5 relative shrink-0">
                    {/* Header with Tabs */}
                    <div className="h-16 px-4 flex items-center justify-between border-b border-white/5 shrink-0">
                        <div className="flex items-center gap-1 bg-black/20 p-1 rounded-lg">
                            <button
                                onClick={() => setActiveTab('frames')}
                                className={`p-1.5 rounded-md transition-all ${activeTab === 'frames' ? 'bg-white/10 text-white shadow-sm' : 'text-white/40 hover:text-white/70'}`}
                                title="All Frames"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
                            </button>
                            <button
                                onClick={() => setActiveTab('history')}
                                className={`p-1.5 rounded-md transition-all ${activeTab === 'history' ? 'bg-white/10 text-white shadow-sm' : 'text-white/40 hover:text-white/70'}`}
                                title="Version History"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            </button>
                        </div>

                        <button
                            onClick={onClose}
                            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 text-white/50 hover:text-white flex items-center justify-center transition-all duration-200"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                        {activeTab === 'frames' ? (
                            <div className="grid grid-cols-2 gap-3">
                                {allNodes.map(node => (
                                    <div
                                        key={node.id}
                                        onClick={() => onSelectNode && onSelectNode(node)}
                                        className={`aspect-square rounded-2xl overflow-hidden cursor-pointer border-2 transition-all relative group ${data.id === node.id ? 'border-accent' : 'border-transparent hover:border-white/20'}`}
                                    >
                                        {node.contentUrl ? (
                                            node.type === NodeType.VIDEO ? (
                                                <VideoPreview
                                                    src={node.contentUrl}
                                                    poster={node.previewImageUrl}
                                                    className="w-full h-full object-cover"
                                                    autoPlay
                                                    loop
                                                    muted
                                                    preferPosterImage
                                                    preload="metadata"
                                                />
                                            ) : (
                                                <img src={node.contentUrl} className="w-full h-full object-cover" />
                                            )
                                        ) : (
                                            <div className="w-full h-full bg-white/5 flex items-center justify-center">
                                                <div className="w-2 h-2 rounded-full bg-white/20" />
                                            </div>
                                        )}
                                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                                            <span className="text-[10px] text-white/90 line-clamp-2">{node.prompt || "Untitled"}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-3">
                                {history.slice().reverse().map((version) => (
                                    <div
                                        key={version.id}
                                        onClick={() => setSelectedVersionId(version.id)}
                                        className={`aspect-square rounded-2xl overflow-hidden cursor-pointer border-2 transition-all relative ${selectedVersionId === version.id ? 'border-accent ring-2 ring-accent/20' : 'border-transparent hover:border-white/20'}`}
                                    >
                                        {data.type === NodeType.VIDEO ? (
                                            <VideoPreview
                                                src={version.contentUrl}
                                                poster={version.previewImageUrl || data.previewImageUrl}
                                                className="w-full h-full object-cover"
                                                autoPlay
                                                loop
                                                muted
                                                preferPosterImage
                                                preload="metadata"
                                            />
                                        ) : (
                                            <img src={version.contentUrl} className="w-full h-full object-cover" />
                                        )}
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 hover:opacity-100 transition-opacity flex flex-col justify-end p-2">
                                            <p className="text-[9px] text-white/90 line-clamp-2 leading-tight">
                                                {version.prompt || "No prompt"}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            <style>{`
            .custom-scrollbar::-webkit-scrollbar {
                width: 4px;
            }
            .custom-scrollbar::-webkit-scrollbar-track {
                background: transparent;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb {
                background: rgba(255, 255, 255, 0.1);
                border-radius: 10px;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                background: rgba(255, 255, 255, 0.2);
            }
        `}</style>
        </div>
    );
};

export default Modal;


import React, { useState } from 'react';

export type ToolType = 'select' | 'pan';

interface ToolbarProps {
  activeTool: ToolType;
  onToolChange: (tool: ToolType) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
}

const Toolbar: React.FC<ToolbarProps> = ({ activeTool, onToolChange, zoom, onZoomChange }) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const handleZoomIn = () => onZoomChange(Math.min(5, zoom + 0.1));
  const handleZoomOut = () => onZoomChange(Math.max(0.1, zoom - 0.1));

  return (
    <div 
        className={`flex flex-col items-center transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] pointer-events-auto relative
            ${isCollapsed ? 'translate-y-[100%]' : '-translate-y-8'}
        `}
    >
      {/* Toggle Tab */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="absolute -top-5 left-1/2 -translate-x-1/2 w-14 h-5 bg-[#1e1e1e] border border-white/10 border-b-0 rounded-t-2xl flex items-center justify-center text-white/50 hover:text-white transition-colors shadow-sm group overflow-hidden"
        title={isCollapsed ? "Show Toolbar" : "Hide Toolbar"}
      >
        <svg 
            className={`w-3 h-3 transition-transform duration-500 ${isCollapsed ? 'rotate-180' : ''}`} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
        >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Main Bar */}
      <div className="flex items-center gap-2 bg-[#1e1e1e] rounded-full border border-white/10 shadow-2xl p-2 px-3">
        {/* Tools */}
        <div className="flex items-center gap-1">
            <button
                onClick={() => onToolChange('select')}
                className={`p-2 rounded-full transition-all ${
                activeTool === 'select' 
                    ? 'bg-white text-black shadow-sm' 
                    : 'text-white/50 hover:text-white hover:bg-white/10'
                }`}
                title="Select (V)"
            >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" /></svg>
            </button>

            <button
                onClick={() => onToolChange('pan')}
                className={`p-2 rounded-full transition-all ${
                activeTool === 'pan' 
                    ? 'bg-white text-black shadow-sm' 
                    : 'text-white/50 hover:text-white hover:bg-white/10'
                }`}
                title="Pan (H)"
            >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11.5V14m0-2.5v-6a1.5 1.5 0 113 0m-3 6a1.5 1.5 0 00-3 0v2a7.5 7.5 0 0015 0v-5a1.5 1.5 0 00-3 0m-6-3V11m0-5.5v-1a1.5 1.5 0 013 0v1m0 0V11m0-5.5a1.5 1.5 0 013 0v3m0 0V11" /></svg>
            </button>
        </div>

        <div className="w-px h-6 bg-white/10" />

        {/* Zoom Controls */}
        <div className="flex items-center gap-1">
            <button
                onClick={handleZoomOut}
                className="p-2 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                title="Zoom Out (-)"
            >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" /></svg>
            </button>
            
            <span className="w-10 text-center text-xs font-medium text-white/70 tabular-nums select-none">
                {Math.round(zoom * 100)}%
            </span>

            <button
                onClick={handleZoomIn}
                className="p-2 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                title="Zoom In (+)"
            >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            </button>
        </div>
      </div>
    </div>
  );
};

export default Toolbar;

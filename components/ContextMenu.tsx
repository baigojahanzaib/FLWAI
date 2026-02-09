
import React from 'react';
import { NodeType } from '../types';

interface ContextMenuProps {
  x: number;
  y: number;
  nodeId?: string; // If present, it's a node context menu
  nodeType?: NodeType;
  onAddNode: () => void;
  onAttachImage: () => void;
  onDownload: (format: 'png' | 'svg' | 'video') => void;
  onDelete: () => void;
  onClose: () => void;
}

const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, nodeId, nodeType, onAddNode, onAttachImage, onDownload, onDelete, onClose }) => {
  // Prevent menu from going off-screen (basic logic)
  const style = {
    top: y,
    left: x,
  };

  const menuClass = "fixed z-50 w-max max-w-[90vw] rounded-2xl border border-white/10 bg-[#1e1e1e]/95 p-1.5 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100";
  const itemClass = "group flex w-full items-center px-1 py-0.5 text-left text-sm text-white/90 transition-colors";
  const itemInnerClass = "inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 transition-all duration-150 group-hover:bg-white/10 group-hover:text-white";

  if (nodeId) {
      // Node Context Menu
      return (
        <div 
          className={menuClass}
          style={style}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-1 border-b border-white/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/40 whitespace-nowrap">Frame Options</div>
          
          <button 
            onClick={() => { onDownload(nodeType === NodeType.VIDEO ? 'video' : 'png'); onClose(); }}
            className={itemClass}
          >
            <span className={itemInnerClass}>
              <svg className="h-4 w-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
              Download {nodeType === NodeType.VIDEO ? 'Video' : 'Image'}
            </span>
          </button>
          
          {nodeType === NodeType.IMAGE && (
              <button 
                onClick={() => { onDownload('svg'); onClose(); }}
                className={itemClass}
              >
                <span className={itemInnerClass}>
                  <svg className="h-4 w-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                  Download as SVG
                </span>
              </button>
          )}

          <div className="my-1 border-b border-white/5"></div>

          <button 
            onClick={() => { onDelete(); onClose(); }}
            className="group flex w-full items-center px-1 py-0.5 text-left text-sm text-red-400 transition-colors"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-2 transition-all duration-150 group-hover:bg-red-500/15 group-hover:text-red-300">
              <svg className="h-4 w-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
              Delete Frame
            </span>
          </button>
        </div>
      );
  }

  // Canvas Context Menu
  return (
    <div 
      className={menuClass}
      style={style}
      onClick={(e) => e.stopPropagation()}
    >
      <button 
        onClick={() => { onAddNode(); onClose(); }}
        className={itemClass}
      >
        <span className={itemInnerClass}>
          <svg className="h-4 w-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v6m3-3H9" />
          </svg>
          Add a node
        </span>
      </button>
      <button 
        onClick={() => { onAttachImage(); onClose(); }}
        className={itemClass}
      >
        <span className={itemInnerClass}>
          <svg className="h-4 w-4 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
          Attach an image
        </span>
      </button>
    </div>
  );
};

export default ContextMenu;

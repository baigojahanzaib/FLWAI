
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { NodeData, NodeHandleSide, NodeType } from '../types';
import VideoPreview from './VideoPreview';
import { getNodeDimensionsForRatio } from '../utils/canvasUtils';

interface NodeFrameProps {
  data: NodeData;
  sourceNodes: NodeData[];
  selected: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onConnectStart: (e: React.MouseEvent, nodeId: string, handle: NodeHandleSide) => void;
  onConnectEnd: (e: React.MouseEvent, nodeId: string, handle: NodeHandleSide) => void;
  onUpdate: (id: string, updates: Partial<NodeData>) => void;
  onGenerate: (id: string, promptOverride?: string, aspectRatioOverride?: '1:1' | '16:9' | '9:16') => void;
  onCancel: (id: string) => void;
  onOpenModal: (data: NodeData) => void;
  onQuickCreate: (id: string, direction: 'top' | 'bottom' | 'left' | 'right') => void;
  onContextMenu: (e: React.MouseEvent, nodeId: string) => void;
}

const NodeFrame: React.FC<NodeFrameProps> = ({
  data,
  sourceNodes,
  selected,
  onMouseDown,
  onConnectStart,
  onConnectEnd,
  onUpdate,
  onGenerate,
  onCancel,
  onOpenModal,
  onQuickCreate,
  onContextMenu
}) => {
  const [promptInput, setPromptInput] = useState(data.prompt);
  const [showAllSources, setShowAllSources] = useState(false);
  const [mentionMenu, setMentionMenu] = useState<{ show: boolean, filter: string }>({ show: false, filter: '' });

  const inputRef = useRef<HTMLTextAreaElement>(null);

  // If a node has content (image/video) but NO prompt, treat it as an "Attached/Static" asset.
  // We hide the input interface for these nodes to keep them clean.
  const isStaticAsset = !!data.contentUrl && !data.prompt;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      if (mentionMenu.show) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      onUpdate(data.id, { prompt: promptInput });
      onGenerate(data.id, promptInput, data.aspectRatio);
    }
    if (e.key === 'Escape') setMentionMenu({ show: false, filter: '' });
  };

  const adjustPromptHeight = useCallback(() => {
    const inputEl = inputRef.current;
    if (!inputEl) return;

    inputEl.style.height = 'auto';
    const computed = window.getComputedStyle(inputEl);
    const lineHeight = parseFloat(computed.lineHeight) || 20;
    const paddingTop = parseFloat(computed.paddingTop) || 0;
    const paddingBottom = parseFloat(computed.paddingBottom) || 0;
    const maxHeight = (lineHeight * 2) + paddingTop + paddingBottom;
    const nextHeight = Math.min(inputEl.scrollHeight, maxHeight);

    inputEl.style.height = `${nextHeight}px`;
    inputEl.style.overflowY = inputEl.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);

  useEffect(() => {
    adjustPromptHeight();
  }, [promptInput, adjustPromptHeight]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setPromptInput(val);

    const mentionMatch = val.match(/(?:^|\s)@([^\s@]*)$/);
    if (mentionMatch) {
      setMentionMenu({ show: true, filter: mentionMatch[1].toLowerCase() });
    } else {
      setMentionMenu({ show: false, filter: '' });
    }
  };

  const insertMention = (node: NodeData) => {
    const shortId = node.id.substring(0, 4);
    const tag = `@Frame-${shortId}`;
    const mentionRegex = /(^|[\s])@[^\s@]*$/;
    const newValue = mentionRegex.test(promptInput)
      ? promptInput.replace(mentionRegex, (_, prefix: string) => `${prefix}${tag} `)
      : `${promptInput}${promptInput && !promptInput.endsWith(' ') ? ' ' : ''}${tag} `;
    setPromptInput(newValue);
    setMentionMenu({ show: false, filter: '' });
    inputRef.current?.focus();
  };

  const toggleRatio = (e: React.MouseEvent) => {
    e.stopPropagation();
    const ratios: ('1:1' | '16:9' | '9:16')[] = ['1:1', '16:9', '9:16'];
    const currentIdx = ratios.indexOf(data.aspectRatio || '1:1');
    const nextRatio = ratios[(currentIdx + 1) % ratios.length];

    const dimensions = getNodeDimensionsForRatio(nextRatio);

    onUpdate(data.id, {
      aspectRatio: nextRatio,
      height: dimensions.height,
      width: dimensions.width
    });
  };

  const maxVisible = 3;
  const visibleSources = showAllSources ? sourceNodes : sourceNodes.slice(0, maxVisible);

  // Debug multiple sources issue
  useEffect(() => {
    if (sourceNodes.length > 0) {
      console.log(`[NodeFrame ${data.id.slice(0, 4)}] Source nodes:`, sourceNodes.map(n => n.id));
    }
  }, [sourceNodes, data.id]);

  const filteredSources = sourceNodes.filter(n =>
    n.id.substring(0, 4).toLowerCase().includes(mentionMenu.filter)
  );

  const getClosestHandleSide = (e: React.MouseEvent<HTMLDivElement>): NodeHandleSide => {
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const distances: Record<NodeHandleSide, number> = {
      top: localY,
      right: rect.width - localX,
      bottom: rect.height - localY,
      left: localX
    };

    return (Object.keys(distances) as NodeHandleSide[]).reduce((closest, side) =>
      distances[side] < distances[closest] ? side : closest
      , 'left');
  };

  const renderAddButton = (direction: 'top' | 'bottom' | 'left' | 'right') => {
    let zoneClasses = '';
    switch (direction) {
      case 'right': zoneClasses = 'top-1/2 left-[calc(100%+32px)] -translate-y-1/2'; break;
      case 'left': zoneClasses = 'top-1/2 right-[calc(100%+32px)] -translate-y-1/2'; break;
      case 'bottom': zoneClasses = 'left-1/2 top-[calc(100%+32px)] -translate-x-1/2'; break;
      case 'top': zoneClasses = 'left-1/2 bottom-[calc(100%+32px)] -translate-x-1/2'; break;
    }
    return (
      <div className={`absolute z-30 ${zoneClasses}`}>
        <button
          onClick={(e) => { e.stopPropagation(); onQuickCreate(data.id, direction); }}
          className="w-8 h-8 rounded-full bg-panel border border-border text-text shadow-lg hover:bg-accent hover:text-white hover:border-accent transition-all opacity-0 group-hover:opacity-100 flex items-center justify-center scale-90 group-hover:scale-100 duration-200"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
        </button>
      </div>
    );
  };

  const renderConnectionHandle = (side: NodeHandleSide) => {
    let positionClasses = '';
    switch (side) {
      case 'left':
        positionClasses = 'top-1/2 -left-3 -translate-y-1/2';
        break;
      case 'right':
        positionClasses = 'top-1/2 -right-3 -translate-y-1/2';
        break;
      case 'top':
        positionClasses = 'left-1/2 -top-3 -translate-x-1/2';
        break;
      case 'bottom':
        positionClasses = 'left-1/2 -bottom-3 -translate-x-1/2';
        break;
    }

    return (
      <div
        key={side}
        className={`absolute w-6 h-6 cursor-crosshair flex items-center justify-center z-40 transition-all opacity-0 group-hover:opacity-100 duration-200 hover:scale-110 ${positionClasses}`}
        onMouseDown={(e) => {
          e.stopPropagation();
          onConnectStart(e, data.id, side);
        }}
        onMouseUp={(e) => {
          e.stopPropagation();
          onConnectEnd(e, data.id, side);
        }}
      >
        <div className="w-3 h-3 bg-panel border-2 border-accent rounded-full shadow-sm" />
      </div>
    );
  };

  return (
    <div
      className={`absolute flex flex-col rounded-3xl overflow-visible transition-shadow duration-200 group
        ${selected ? 'ring-2 ring-accent shadow-2xl shadow-accent/20 z-20' : 'ring-1 ring-border shadow-xl hover:ring-text/20 z-10'}
        bg-panel
      `}
      data-node-frame="true"
      data-node-id={data.id}
      style={{
        transform: `translate(${data.x}px, ${data.y}px)`,
        width: data.width,
        height: data.height,
      }}
      onMouseDown={onMouseDown}
      onMouseUp={(e) => onConnectEnd(e, data.id, getClosestHandleSide(e))}
      onDoubleClick={(e) => { e.stopPropagation(); onOpenModal(data); }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, data.id); }}
    >
      <div className="w-full h-full relative overflow-hidden rounded-3xl bg-canvas/50">

        {data.status === 'loading' && (
          <div className="absolute inset-0 z-10 pointer-events-none">
            <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/10 to-transparent" />
          </div>
        )}

        {data.contentUrl ? (
          data.type === NodeType.VIDEO ? (
            <VideoPreview
              src={data.contentUrl}
              poster={data.previewImageUrl}
              dataNodeMedia
              className="w-full h-full object-cover pointer-events-none"
              autoPlay
              loop
              muted
            />
          ) : (
            <img src={data.contentUrl} data-node-media="true" alt="Generated" className="w-full h-full object-cover pointer-events-none" />
          )
        ) : (
          <div className="w-full h-full" />
        )}

        {/* Top Controls Overlay */}
        <div className="absolute top-3 left-3 right-3 flex justify-between items-start z-30 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
          {/* Aspect Ratio Toggle (Top Left) */}
          <button
            onClick={toggleRatio}
            className="pointer-events-auto px-2 py-1 rounded-md bg-black/40 hover:bg-black/60 backdrop-blur-md text-[10px] font-mono text-white/90 transition-colors border border-white/10 shadow-sm"
            title="Toggle Aspect Ratio"
          >
            {data.aspectRatio || '1:1'}
          </button>

          {/* Expand Button (Top Right) */}
          {data.contentUrl && (
            <button
              onClick={(e) => { e.stopPropagation(); onOpenModal(data); }}
              className="pointer-events-auto w-8 h-8 flex items-center justify-center bg-black/40 hover:bg-black/60 text-white rounded-full backdrop-blur-md transition-colors border border-white/10 shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" /></svg>
            </button>
          )}
        </div>

        {/* Bottom Input Overlay - HIDDEN for static assets (uploads) */}
        {!isStaticAsset && (
          <div className="absolute bottom-0 left-0 right-0 pt-16 pb-4 px-4 bg-gradient-to-t from-black/95 via-black/60 to-transparent flex flex-col gap-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300 z-30">

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 flex-wrap">
                {visibleSources.map((node) => (
                  <div key={node.id} className="w-8 h-8 rounded-md overflow-hidden border border-white/20 bg-black/50 relative" title={`Source: ${node.prompt}`}>
                    {node.contentUrl && (
                      node.type === NodeType.VIDEO ? (
                        <VideoPreview
                          src={node.contentUrl}
                          poster={node.previewImageUrl}
                          className="w-full h-full object-cover"
                          autoPlay
                          loop
                          muted
                          preferPosterImage
                        />
                      ) : (
                        <img src={node.contentUrl} className="w-full h-full object-cover" />
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative flex gap-3 items-end w-full">
              {/* Minimal Mention Dropdown */}
              {mentionMenu.show && filteredSources.length > 0 && (
                <div className="absolute bottom-full left-0 z-50 mb-2 w-max max-w-[90vw] rounded-2xl border border-white/10 bg-[#1a1a1a]/95 p-1.5 shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-1 duration-100">
                  <div className="py-0.5">
                    {filteredSources.map(node => (
                      <button
                        key={node.id}
                        onClick={(e) => { e.stopPropagation(); insertMention(node); }}
                        className="group flex w-full items-center px-1 py-0.5 text-left text-[10px] text-gray-300 transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full px-2.5 py-1.5 transition-all duration-150 group-hover:bg-white/10 group-hover:text-white">
                          <div className="w-3 h-3 rounded-[2px] bg-white/20 overflow-hidden flex-shrink-0">
                            {node.contentUrl && (
                              node.type === NodeType.VIDEO ? (
                                <VideoPreview
                                  src={node.contentUrl}
                                  poster={node.previewImageUrl}
                                  className="w-full h-full object-cover"
                                  autoPlay
                                  loop
                                  muted
                                  preferPosterImage
                                />
                              ) : (
                                <img src={node.contentUrl} className="w-full h-full object-cover" />
                              )
                            )}
                          </div>
                          <span>Frame-{node.id.substring(0, 4)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <textarea
                ref={inputRef}
                rows={1}
                className="flex-1 bg-transparent text-sm leading-5 text-white px-0 py-2 outline-none placeholder-white/50 border-none focus:ring-0 transition-colors font-medium resize-none disabled:opacity-50"
                placeholder={data.status === 'loading' ? "Generating..." : "Type @ to connect..."}
                value={promptInput}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                onMouseDown={(e) => e.stopPropagation()}
                disabled={data.status === 'loading'}
              />
              <button
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-lg shrink-0 ${data.status === 'loading'
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-white text-black'
                  }`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (data.status === 'loading') {
                    onCancel(data.id);
                  } else {
                    onUpdate(data.id, { prompt: promptInput });
                    onGenerate(data.id, promptInput, data.aspectRatio);
                  }
                }}
              >
                {data.status === 'loading' ? (
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 12h14M12 5l7 7-7 7" /></svg>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {(['left', 'right', 'top', 'bottom'] as NodeHandleSide[]).map(renderConnectionHandle)}

      {renderAddButton('right')}
      {renderAddButton('left')}
      {renderAddButton('top')}
      {renderAddButton('bottom')}
    </div>
  );
};

export default NodeFrame;

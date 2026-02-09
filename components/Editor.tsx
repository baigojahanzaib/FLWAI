import React, { useState, useRef, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';

// Components
import NodeFrame from './NodeFrame';
import ConnectionLine, { buildConnectionPath, getHandlePosition, inferFacingHandle } from './ConnectionLine';
import Toolbar from './Toolbar';
import Modal from './Modal';
import ContextMenu from './ContextMenu';
import ApiKeyPrompt from './ApiKeyPrompt';
import EditorHeader from './EditorHeader';
import MultiSelectToolbar from './MultiSelectToolbar';

// Types
import { NodeData, NodeType, NodeHandleSide } from '../types';

// Services
import * as Gemini from '../services/geminiService';
import { getEffectiveApiKey } from '../services/apiKeyService';

// Hooks
import { useProjectPersistence } from '../hooks/useProjectPersistence';
import { useCanvasInteractions } from '../hooks/useCanvasInteractions';
import { useNodeOperations } from '../hooks/useNodeOperations';

// Utils
import {
  calculateGridLayout,
  isAffirmativeSequenceReply,
  isNegativeSequenceReply,
  isLikelyVideoPlanningPrompt,
  extractThinkingTag,
  resolveNodeByReference,
  getNodeDimensionsForRatio,
  toCanvasAspectRatio,
  CanvasAspectRatio
} from '../utils/canvasUtils';

interface EditorProps {
  projectId: string;
  onBack: () => void;
}



const Editor: React.FC<EditorProps> = ({ projectId, onBack }) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const contextMenuFileInputRef = useRef<HTMLInputElement>(null);
  const pendingAttachPosRef = useRef<{ x: number, y: number } | null>(null);

  // API Key State
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [isDarkMode] = useState(true);

  // Modal State  
  const [modalData, setModalData] = useState<NodeData | null>(null);



  // Chat State


  // --- Project Persistence Hook ---
  const persistence = useProjectPersistence({ projectId, canvasRef });
  const {
    nodes, connections, viewport, projectName, isLoaded,
    setNodes, setConnections, setViewport,
    nodesRef, connectionsRef,
    handleBack: handleBackPersistence,
    handleNameChange, handleNameBlur, handleNameKeyDown,
  } = persistence;

  // Connection selection state (needed by canvas interactions)
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());

  // --- Node Operations Hook ---
  const nodeOps = useNodeOperations({
    nodesRef,
    connectionsRef,
    setNodes,
    setConnections,
    setSelectedNodeIds,
    setHasApiKey,
    modalData,
    setModalData
  });
  const { updateNode, addNode, addNodeWithAspectRatio, connectNodesIfMissing, handleQuickCreate, handleGenerate, handleCancel } = nodeOps;

  // --- Canvas Interactions Hook ---
  const handleLinkDropOnEmptySpace = useCallback((sourceId: string, sourceHandle: NodeHandleSide, canvasX: number, canvasY: number) => {
    // Find the source node to inherit its aspect ratio
    const sourceNode = nodesRef.current.find(n => n.id === sourceId);
    const inheritedRatio: CanvasAspectRatio = sourceNode?.aspectRatio || '1:1';

    // Create a node with the same aspect ratio as the source
    const newNodeId = addNodeWithAspectRatio(NodeType.IMAGE, canvasX, canvasY, '', inheritedRatio);

    // Determine the target handle based on the source handle to make a clean connection
    // If dragging from right, connect to left. If from bottom, connect to top, etc.
    let targetHandle: NodeHandleSide = 'left';
    if (sourceHandle === 'left') targetHandle = 'right';
    if (sourceHandle === 'top') targetHandle = 'bottom';
    if (sourceHandle === 'bottom') targetHandle = 'top';

    // Create the connection
    connectNodesIfMissing(sourceId, newNodeId, sourceHandle, targetHandle);
  }, [nodesRef, addNodeWithAspectRatio, connectNodesIfMissing]);

  const interactions = useCanvasInteractions({
    canvasRef,
    nodes,
    viewport,
    setViewport,
    setNodes,
    setConnections,
    connectionsRef,
    selectedConnectionId,
    setSelectedConnectionId,
    selectedNodeIds,
    setSelectedNodeIds,
    onLinkDropOnEmptySpace: handleLinkDropOnEmptySpace
  });
  const {
    activeTool, setActiveTool,
    isPanning, isLinking, tempLink,
    selectionBox, spacePressed,
    contextMenu, setContextMenu,
    screenToCanvas, handleZoomChange,
    handleCanvasMouseDown, handleMouseMove, handleMouseUp,
    handleContextMenu, handleNodeContextMenu,
    handleNodeMouseDown, handleConnectionMouseDown,
    startLinking, endLinking
  } = interactions;

  // --- Derived Connection Selection Cleanup ---
  useEffect(() => {
    if (selectedConnectionId && !connections.some(c => c.id === selectedConnectionId)) {
      setSelectedConnectionId(null);
    }
  }, [connections, selectedConnectionId]);

  // --- API Key Check ---
  useEffect(() => {
    const checkKey = async () => {
      // Check for AI Studio environment (iframe/embedded context)
      if ((window as any).aistudio && (window as any).aistudio.hasSelectedApiKey) {
        const has = await (window as any).aistudio.hasSelectedApiKey();
        if (has) {
          setHasApiKey(true);
          return;
        }
      }

      // Check local storage or env vars
      const key = getEffectiveApiKey();
      setHasApiKey(!!key);
    };
    checkKey();
  }, []);

  // --- Dark Mode ---
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // --- Handlers ---
  const handleSelectKey = async () => {
    if ((window as any).aistudio && (window as any).aistudio.openSelectKey) {
      await (window as any).aistudio.openSelectKey();
      setHasApiKey(true);
    } else {
      // For local input, the prompt component handles saving to localStorage.
      // We just need to update the state here to dismiss the prompt.
      // Re-verify the key exists just to be safe.
      const key = getEffectiveApiKey();
      if (key) {
        setHasApiKey(true);
      }
    }
  };

  const handleBack = async () => {
    await handleBackPersistence(onBack);
  };

  // --- Alignment & Distribution Handlers ---
  const getSelectedNodes = () => nodes.filter(n => selectedNodeIds.has(n.id));

  const arrangeGrid = () => {
    const selected = getSelectedNodes();
    const updates = calculateGridLayout(selected, { gridColsInput: '', gridRowsInput: '', gridGapXInput: '40', gridGapYInput: '40' });
    if (!updates) return;
    setNodes(prev => prev.map(node => {
      const update = updates.get(node.id);
      if (!update) return node;
      return { ...node, x: update.x, y: update.y };
    }));
  };

  const alignLeft = () => {
    const selected = getSelectedNodes();
    if (selected.length < 2) return;
    const minX = Math.min(...selected.map(n => n.x));
    setNodes(prev => prev.map(n => selectedNodeIds.has(n.id) ? { ...n, x: minX } : n));
  };

  const alignCenterH = () => {
    const selected = getSelectedNodes();
    if (selected.length < 2) return;
    const minX = Math.min(...selected.map(n => n.x));
    const maxX = Math.max(...selected.map(n => n.x + n.width));
    const centerX = (minX + maxX) / 2;
    setNodes(prev => prev.map(n => selectedNodeIds.has(n.id) ? { ...n, x: centerX - n.width / 2 } : n));
  };

  const alignRight = () => {
    const selected = getSelectedNodes();
    if (selected.length < 2) return;
    const maxX = Math.max(...selected.map(n => n.x + n.width));
    setNodes(prev => prev.map(n => selectedNodeIds.has(n.id) ? { ...n, x: maxX - n.width } : n));
  };

  const alignTop = () => {
    const selected = getSelectedNodes();
    if (selected.length < 2) return;
    const minY = Math.min(...selected.map(n => n.y));
    setNodes(prev => prev.map(n => selectedNodeIds.has(n.id) ? { ...n, y: minY } : n));
  };

  const alignCenterV = () => {
    const selected = getSelectedNodes();
    if (selected.length < 2) return;
    const minY = Math.min(...selected.map(n => n.y));
    const maxY = Math.max(...selected.map(n => n.y + n.height));
    const centerY = (minY + maxY) / 2;
    setNodes(prev => prev.map(n => selectedNodeIds.has(n.id) ? { ...n, y: centerY - n.height / 2 } : n));
  };

  const alignBottom = () => {
    const selected = getSelectedNodes();
    if (selected.length < 2) return;
    const maxY = Math.max(...selected.map(n => n.y + n.height));
    setNodes(prev => prev.map(n => selectedNodeIds.has(n.id) ? { ...n, y: maxY - n.height } : n));
  };

  const distributeH = () => {
    const selected = getSelectedNodes().sort((a, b) => a.x - b.x);
    if (selected.length < 3) return;
    const totalWidth = selected.reduce((sum, n) => sum + n.width, 0);
    const minX = selected[0].x;
    const maxX = selected[selected.length - 1].x + selected[selected.length - 1].width;
    const gap = (maxX - minX - totalWidth) / (selected.length - 1);
    let currentX = minX;
    const updates = new Map<string, number>();
    selected.forEach(n => {
      updates.set(n.id, currentX);
      currentX += n.width + gap;
    });
    setNodes(prev => prev.map(n => updates.has(n.id) ? { ...n, x: updates.get(n.id)! } : n));
  };

  const distributeV = () => {
    const selected = getSelectedNodes().sort((a, b) => a.y - b.y);
    if (selected.length < 3) return;
    const totalHeight = selected.reduce((sum, n) => sum + n.height, 0);
    const minY = selected[0].y;
    const maxY = selected[selected.length - 1].y + selected[selected.length - 1].height;
    const gap = (maxY - minY - totalHeight) / (selected.length - 1);
    let currentY = minY;
    const updates = new Map<string, number>();
    selected.forEach(n => {
      updates.set(n.id, currentY);
      currentY += n.height + gap;
    });
    setNodes(prev => prev.map(n => updates.has(n.id) ? { ...n, y: updates.get(n.id)! } : n));
  };

  const handleManualAdd = () => {
    const center = screenToCanvas(window.innerWidth / 2, window.innerHeight / 2);
    addNode(NodeType.IMAGE, center.x, center.y);
  };

  const handleContextMenuAddNode = () => {
    if (contextMenu) {
      const { x, y } = screenToCanvas(contextMenu.x, contextMenu.y);
      addNode(NodeType.IMAGE, x, y);
      setContextMenu(null);
    }
  };

  const handleContextMenuAttach = () => {
    if (contextMenu) {
      pendingAttachPosRef.current = { x: contextMenu.x, y: contextMenu.y };
      contextMenuFileInputRef.current?.click();
      setContextMenu(null);
    }
  };

  const handleContextMenuFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && pendingAttachPosRef.current) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result && pendingAttachPosRef.current) {
          const { x, y } = screenToCanvas(pendingAttachPosRef.current.x, pendingAttachPosRef.current.y);
          addNode(NodeType.IMAGE, x, y, '', ev.target.result as string);
          pendingAttachPosRef.current = null;
        }
      };
      reader.readAsDataURL(e.target.files[0]);
    }
    e.target.value = '';
  };

  const handleDownload = (format: 'png' | 'svg' | 'video') => {
    if (!contextMenu?.nodeId) return;
    const node = nodes.find(n => n.id === contextMenu.nodeId);
    if (!node || !node.contentUrl) return;

    const link = document.createElement('a');

    if (format === 'svg' && node.type === NodeType.IMAGE) {
      const svgContent = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${node.width}" height="${node.height}">
            <image href="${node.contentUrl}" width="100%" height="100%" />
        </svg>
      `;
      const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
      link.href = URL.createObjectURL(blob);
      link.download = `frame-${node.id.substring(0, 4)}.svg`;
    } else {
      link.href = node.contentUrl;
      link.download = `frame-${node.id.substring(0, 4)}.${format === 'video' ? 'mp4' : 'png'}`;
    }

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteNode = () => {
    if (!contextMenu?.nodeId) return;
    setNodes(prev => {
      const next = prev.filter(n => n.id !== contextMenu.nodeId);
      nodesRef.current = next;
      return next;
    });
    setConnections(prev => {
      const next = prev.filter(c => c.sourceId !== contextMenu.nodeId && c.targetId !== contextMenu.nodeId);
      connectionsRef.current = next;
      return next;
    });
    if (selectedNodeIds.has(contextMenu.nodeId)) setSelectedNodeIds(new Set());
  };

  // --- Chat Logic (simplified - delegates to existing Gemini service) ---


  // --- Render Gates ---
  if (hasApiKey === false) {
    return <ApiKeyPrompt onSelectKey={handleSelectKey} />;
  }

  if (hasApiKey === null || !isLoaded) {
    return <div className="w-screen h-screen bg-black" />;
  }

  return (
    <div className={`flex w-screen h-screen bg-black overflow-hidden font-sans select-none 
      ${isPanning ? 'cursor-grabbing' : (activeTool === 'pan' || spacePressed ? 'cursor-grab' : 'cursor-default')}
    `}>
      <input type="file" ref={contextMenuFileInputRef} className="hidden" accept="image/*" onChange={handleContextMenuFileChange} />

      {/* Main Canvas Container */}
      <div className="flex-1">
        <div className="relative h-full w-full overflow-hidden bg-canvas text-text">
          {/* Top Left Header Bar */}
          <EditorHeader
            projectName={projectName}
            onBack={handleBack}
            onNameChange={handleNameChange}
            onNameBlur={handleNameBlur}
            onNameKeyDown={handleNameKeyDown}
          />

          {/* Canvas */}
          <div ref={canvasRef} className="w-full h-full overflow-hidden" onMouseDown={handleCanvasMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onContextMenu={handleContextMenu} id="canvas-bg">
            <div style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`, transformOrigin: '0 0' }} className="relative w-full h-full">
              <svg className="absolute top-0 left-0 w-[100000px] h-[100000px] -z-10 overflow-visible">
                {connections.map(conn => {
                  const source = nodes.find(n => n.id === conn.sourceId);
                  const target = nodes.find(n => n.id === conn.targetId);
                  if (!source || !target) return null;
                  const isConnectedToSelectedNode = selectedNodeIds.has(conn.sourceId) || selectedNodeIds.has(conn.targetId);

                  return (
                    <ConnectionLine
                      key={conn.id}
                      source={source}
                      target={target}
                      sourceHandle={conn.sourceHandle}
                      targetHandle={conn.targetHandle}
                      selected={selectedConnectionId === conn.id || isConnectedToSelectedNode}
                      onMouseDown={(e) => handleConnectionMouseDown(e, conn.id)}
                    />
                  );
                })}
                {isLinking && tempLink && (() => {
                  const sourceNode = nodes.find(n => n.id === tempLink.startId);
                  if (!sourceNode) return null;
                  const sourcePoint = getHandlePosition(sourceNode, tempLink.startHandle);
                  const targetPoint = { x: tempLink.x, y: tempLink.y };
                  const targetHandle = inferFacingHandle(sourcePoint, targetPoint);
                  const path = buildConnectionPath(sourcePoint, tempLink.startHandle, targetPoint, targetHandle);
                  return (
                    <path d={path} stroke="var(--text-color)" strokeOpacity="0.3" strokeWidth="2" strokeDasharray="5,5" fill="none" />
                  );
                })()}
              </svg>
              {nodes.map(node => (
                <NodeFrame
                  key={node.id}
                  data={node}
                  selected={selectedNodeIds.has(node.id)}
                  sourceNodes={connections.filter(c => c.targetId === node.id).map(c => nodes.find(n => n.id === c.sourceId)).filter((n): n is NodeData => !!n)}
                  onMouseDown={(e) => handleNodeMouseDown(e, node.id)}
                  onConnectStart={startLinking}
                  onConnectEnd={endLinking}
                  onUpdate={updateNode}
                  onGenerate={handleGenerate}
                  onCancel={handleCancel}
                  onOpenModal={(data) => setModalData(data)}
                  onQuickCreate={handleQuickCreate}
                  onContextMenu={handleNodeContextMenu}
                />
              ))}
            </div>
          </div>

          {/* Overlays */}
          {contextMenu && (
            <ContextMenu
              x={contextMenu.x}
              y={contextMenu.y}
              nodeId={contextMenu.nodeId}
              nodeType={nodes.find(n => n.id === contextMenu.nodeId)?.type}
              onAddNode={handleContextMenuAddNode}
              onAttachImage={handleContextMenuAttach}
              onDownload={handleDownload}
              onDelete={handleDeleteNode}
              onClose={() => setContextMenu(null)}
            />
          )}

          {selectionBox && <div className="absolute border border-accent/50 bg-accent/10 pointer-events-none z-50" style={{ left: selectionBox.x, top: selectionBox.y, width: selectionBox.width, height: selectionBox.height }} />}

          <MultiSelectToolbar
            selectedCount={selectedNodeIds.size}
            selectedNodes={nodes.filter(n => selectedNodeIds.has(n.id))}
            onArrangeGrid={arrangeGrid}
            onAlignLeft={alignLeft}
            onAlignCenterH={alignCenterH}
            onAlignRight={alignRight}
            onAlignTop={alignTop}
            onAlignCenterV={alignCenterV}
            onAlignBottom={alignBottom}
            onDistributeH={distributeH}
            onDistributeV={distributeV}
          />

          {/* Minimal Toolbar */}
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 z-40">
            <Toolbar
              activeTool={activeTool}
              onToolChange={setActiveTool}
              zoom={viewport.zoom}
              onZoomChange={handleZoomChange}
            />
          </div>

          {modalData && <Modal
            data={modalData}
            allNodes={nodes}
            onClose={() => setModalData(null)}
            onSelectNode={(node) => setModalData(node)}
            onRegenerate={handleGenerate}
            onUpdate={updateNode}
          />}
        </div>
      </div>
    </div>
  );
};

export default Editor;

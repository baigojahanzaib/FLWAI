import React, { useState, useRef, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { NodeData, Viewport, NodeHandleSide } from '../types';
import { ToolType } from '../components/Toolbar';
import { screenToCanvas as screenToCanvasUtil, toCanvasLocalPoint as toCanvasLocalPointUtil } from '../utils/canvasUtils';

const BOX_SELECT_ACTIVATION_PX = 4;

interface UseCanvasInteractionsOptions {
    canvasRef: React.RefObject<HTMLDivElement>;
    nodes: NodeData[];
    viewport: Viewport;
    setViewport: React.Dispatch<React.SetStateAction<Viewport>>;
    setNodes: React.Dispatch<React.SetStateAction<NodeData[]>>;
    setConnections: React.Dispatch<React.SetStateAction<any[]>>;
    connectionsRef: React.MutableRefObject<any[]>;
    selectedConnectionId: string | null;
    setSelectedConnectionId: React.Dispatch<React.SetStateAction<string | null>>;
    selectedNodeIds: Set<string>;
    setSelectedNodeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
    onLinkDropOnEmptySpace?: (sourceId: string, sourceHandle: NodeHandleSide, canvasX: number, canvasY: number) => void;
}

interface UseCanvasInteractionsReturn {
    // State
    activeTool: ToolType;
    setActiveTool: React.Dispatch<React.SetStateAction<ToolType>>;
    selectedNodeIds: Set<string>;
    setSelectedNodeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
    isPanning: boolean;
    isDraggingNode: boolean;
    isLinking: boolean;
    isBoxSelecting: boolean;
    tempLink: { startId: string; startHandle: NodeHandleSide; x: number; y: number } | null;
    selectionBox: { x: number; y: number; width: number; height: number } | null;
    spacePressed: boolean;
    contextMenu: { x: number; y: number; show: boolean; nodeId?: string } | null;
    setContextMenu: React.Dispatch<React.SetStateAction<{ x: number; y: number; show: boolean; nodeId?: string } | null>>;

    // Helpers
    screenToCanvas: (sx: number, sy: number) => { x: number; y: number };
    toCanvasLocalPoint: (sx: number, sy: number) => { x: number; y: number };
    handleZoomChange: (newZoom: number) => void;

    // Handlers
    handleCanvasMouseDown: (e: React.MouseEvent) => void;
    handleMouseMove: (e: React.MouseEvent) => void;
    handleMouseUp: () => void;
    handleContextMenu: (e: React.MouseEvent) => void;
    handleNodeContextMenu: (e: React.MouseEvent, nodeId: string) => void;
    handleNodeMouseDown: (e: React.MouseEvent, nodeId: string) => void;
    handleConnectionMouseDown: (e: React.MouseEvent<SVGPathElement>, connectionId: string) => void;
    startLinking: (e: React.MouseEvent, nodeId: string, handle: NodeHandleSide) => void;
    endLinking: (e: React.MouseEvent, targetNodeId: string, targetHandle: NodeHandleSide) => void;
}

export const useCanvasInteractions = ({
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
    onLinkDropOnEmptySpace
}: UseCanvasInteractionsOptions): UseCanvasInteractionsReturn => {
    // --- State ---
    const [activeTool, setActiveTool] = useState<ToolType>('select');
    // selectedNodeIds is now passed in as a prop
    const [isPanning, setIsPanning] = useState(false);
    const [isDraggingNode, setIsDraggingNode] = useState(false);
    const [hasDraggedNode, setHasDraggedNode] = useState(false); // Track if node was actually moved
    const [isLinking, setIsLinking] = useState(false);
    const [isBoxSelecting, setIsBoxSelecting] = useState(false);
    const [tempLink, setTempLink] = useState<{ startId: string; startHandle: NodeHandleSide; x: number; y: number } | null>(null);
    const [dragStartPos, setDragStartPos] = useState({ x: 0, y: 0 });
    const [selectionBox, setSelectionBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
    const [spacePressed, setSpacePressed] = useState(false);
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; show: boolean; nodeId?: string } | null>(null);

    const lastMousePosRef = useRef({ x: 0, y: 0 });
    // Refs for linking state to avoid closure issues in callbacks
    const isLinkingRef = useRef(false);
    const tempLinkRef = useRef<{ startId: string; startHandle: NodeHandleSide; x: number; y: number } | null>(null);

    // --- Helpers ---
    const screenToCanvas = useCallback((sx: number, sy: number) => {
        const rect = canvasRef.current?.getBoundingClientRect() ?? null;
        return screenToCanvasUtil(sx, sy, rect, viewport);
    }, [canvasRef, viewport]);

    const toCanvasLocalPoint = useCallback((sx: number, sy: number) => {
        const rect = canvasRef.current?.getBoundingClientRect() ?? null;
        return toCanvasLocalPointUtil(sx, sy, rect);
    }, [canvasRef]);

    const handleZoomChange = useCallback((newZoom: number) => {
        const clamped = Math.max(0.1, Math.min(5, newZoom));
        setViewport(prev => ({ ...prev, zoom: clamped }));
    }, [setViewport]);

    // --- Keyboard Effects ---
    useEffect(() => {
        const isEditableTarget = (target: EventTarget | null) => {
            if (!(target instanceof HTMLElement)) return false;
            const tagName = target.tagName;
            return target.isContentEditable || tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            const isEditable = isEditableTarget(e.target);

            if (e.code === 'Space' && !e.repeat && !isEditable) {
                setSpacePressed(true);
            }

            if (!isEditable && (e.key === 'Backspace' || e.key === 'Delete')) {
                if (selectedConnectionId) {
                    setConnections(prev => {
                        const next = prev.filter(conn => conn.id !== selectedConnectionId);
                        connectionsRef.current = next;
                        return next;
                    });
                    setSelectedConnectionId(null);
                    return;
                }

                if (selectedNodeIds.size > 0) {
                    e.preventDefault();
                    const nodesToDelete = new Set(selectedNodeIds);

                    setNodes(prev => {
                        const next = prev.filter(n => !nodesToDelete.has(n.id));
                        return next;
                    });

                    // Cleanup connections for deleted nodes
                    setConnections(prev => {
                        const next = prev.filter(c => !nodesToDelete.has(c.sourceId) && !nodesToDelete.has(c.targetId));
                        connectionsRef.current = next;
                        return next;
                    });

                    setSelectedNodeIds(new Set());
                }
                return;
            }

            if (e.ctrlKey || e.metaKey) {
                const isZoomIn = e.key === '=' || e.key === '+' || e.key === 'Add';
                const isZoomOut = e.key === '-' || e.key === '_' || e.key === 'Subtract';
                const isZoomReset = e.key === '0';

                if (isZoomIn || isZoomOut) {
                    e.preventDefault();
                    const delta = isZoomOut ? -0.2 : 0.2;
                    setViewport(prev => ({ ...prev, zoom: Math.max(0.1, Math.min(5, prev.zoom + delta)) }));
                }
                if (isZoomReset) {
                    e.preventDefault();
                    setViewport(prev => ({ ...prev, zoom: 1 }));
                }
            }

            if (!e.repeat && !isEditable) {
                if (e.key.toLowerCase() === 'v') setActiveTool('select');
                if (e.key.toLowerCase() === 'h') setActiveTool('pan');
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.code === 'Space') {
                setSpacePressed(false);
                setIsPanning(false);
            }
        };

        const handleWindowWheel = (e: WheelEvent) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const zoomFactor = -e.deltaY * 0.001;
                setViewport(prev => ({
                    ...prev,
                    zoom: Math.max(0.1, Math.min(5, prev.zoom + zoomFactor))
                }));
            }
        };

        window.addEventListener('keydown', handleKeyDown, { passive: false });
        window.addEventListener('keyup', handleKeyUp);
        window.addEventListener('wheel', handleWindowWheel, { passive: false });

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            window.removeEventListener('wheel', handleWindowWheel);
        };
    }, [selectedConnectionId, setConnections, connectionsRef, setSelectedConnectionId, setViewport]);

    // --- Canvas Wheel ---
    useEffect(() => {
        const container = canvasRef.current;
        if (!container) return;

        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            if (e.ctrlKey || e.metaKey) return;
            setViewport(prev => ({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
        };

        container.addEventListener('wheel', onWheel, { passive: false });
        return () => container.removeEventListener('wheel', onWheel);
    }, [canvasRef, setViewport]);

    // --- Global MouseUp for Connection Cleanup ---
    // This ensures that if mouseUp happens on an element that blocks the React event,
    // we still clear the linking state to prevent "sticky" connection lines
    useEffect(() => {
        const handleGlobalMouseUp = (e: MouseEvent) => {
            // Only handle if we're currently linking
            if (!isLinkingRef.current) return;

            console.log('[globalMouseUp] Clearing linking state');

            if (tempLinkRef.current && canvasRef.current) {
                // Capture values before async operations
                const sourceId = tempLinkRef.current.startId;
                const sourceHandle = tempLinkRef.current.startHandle;

                // Convert screen coordinates to canvas coordinates
                const rect = canvasRef.current.getBoundingClientRect();
                const canvasX = (e.clientX - rect.left - viewport.x) / viewport.zoom;
                const canvasY = (e.clientY - rect.top - viewport.y) / viewport.zoom;

                console.log('[globalMouseUp] Cursor position:', { canvasX, canvasY });

                // Find the topmost node under the cursor (last one in array that matches, as they render on top)
                let targetNode: NodeData | null = null;
                const HIT_PADDING = 20; // Allow 20px padding for easier connections

                for (let i = nodes.length - 1; i >= 0; i--) {
                    const node = nodes[i];
                    if (canvasX >= node.x - HIT_PADDING &&
                        canvasX <= node.x + node.width + HIT_PADDING &&
                        canvasY >= node.y - HIT_PADDING &&
                        canvasY <= node.y + node.height + HIT_PADDING) {
                        targetNode = node;
                        break;
                    }
                }

                // Create connection if we found a different node
                if (targetNode && targetNode.id !== sourceId) {
                    console.log('[globalMouseUp] Found target node:', targetNode.id);
                    const exists = connectionsRef.current.find(
                        c => c.sourceId === sourceId && c.targetId === targetNode!.id
                    );
                    if (!exists) {
                        console.log('[globalMouseUp] Creating connection to', targetNode.id);
                        // Determine closest handle based on distance
                        const halfWidth = targetNode.width / 2;
                        const halfHeight = targetNode.height / 2;
                        const centerX = targetNode.x + halfWidth;
                        const centerY = targetNode.y + halfHeight;

                        const handles: { side: NodeHandleSide; x: number; y: number }[] = [
                            { side: 'left', x: targetNode.x, y: centerY },
                            { side: 'right', x: targetNode.x + targetNode.width, y: centerY },
                            { side: 'top', x: centerX, y: targetNode.y },
                            { side: 'bottom', x: centerX, y: targetNode.y + targetNode.height }
                        ];

                        let closestHandle: NodeHandleSide = 'left'; // Default
                        let minDistance = Infinity;

                        const cursorX = canvasX;
                        const cursorY = canvasY;

                        for (const handle of handles) {
                            const distance = Math.sqrt(
                                Math.pow(cursorX - handle.x, 2) + Math.pow(cursorY - handle.y, 2)
                            );
                            if (distance < minDistance) {
                                minDistance = distance;
                                closestHandle = handle.side;
                            }
                        }
                        const targetHandle = closestHandle;

                        setConnections(prev => {
                            const next = [...prev, {
                                id: uuidv4(),
                                sourceId: sourceId,
                                targetId: targetNode!.id,
                                sourceHandle: sourceHandle,
                                targetHandle: targetHandle as NodeHandleSide
                            }];
                            connectionsRef.current = next;
                            return next;
                        });
                    }
                } else if (!targetNode && onLinkDropOnEmptySpace) {
                    // Dropped on empty space
                    console.log('[globalMouseUp] Dropped on empty space');
                    onLinkDropOnEmptySpace(sourceId, sourceHandle, canvasX, canvasY);
                }
            }

            // Clear linking state
            setIsLinking(false);
            setTempLink(null);
            isLinkingRef.current = false;
            tempLinkRef.current = null;
        };

        // Use capture phase to get the event before any element can block it
        window.addEventListener('mouseup', handleGlobalMouseUp, { capture: true });
        return () => window.removeEventListener('mouseup', handleGlobalMouseUp, { capture: true });
    }, [connectionsRef, setConnections, nodes, viewport, canvasRef, onLinkDropOnEmptySpace]);

    // --- Mouse Handlers ---
    const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
        if (e.button !== 2 && contextMenu) setContextMenu(null);

        lastMousePosRef.current = { x: e.clientX, y: e.clientY };

        const isLeftClick = e.button === 0;
        const isMiddleClick = e.button === 1;

        if (isLeftClick) setSelectedConnectionId(null);

        if (spacePressed || isMiddleClick || (activeTool === 'pan' && isLeftClick)) {
            setIsPanning(true);
            return;
        }

        if (!isLeftClick || activeTool !== 'select') return;

        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-node-frame="true"]')) return;
        if (target?.closest('input, textarea, button, select, [contenteditable="true"]')) return;

        if (!e.shiftKey) setSelectedNodeIds(new Set());
        setIsBoxSelecting(true);
        setDragStartPos(toCanvasLocalPoint(e.clientX, e.clientY));
        setSelectionBox(null);
    }, [contextMenu, spacePressed, activeTool, toCanvasLocalPoint, setSelectedConnectionId]);

    const handleContextMenu = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setContextMenu({ x: e.clientX, y: e.clientY, show: true });
    }, []);

    const handleNodeContextMenu = useCallback((e: React.MouseEvent, nodeId: string) => {
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({ x: e.clientX, y: e.clientY, show: true, nodeId });
    }, []);

    const handleNodeMouseDown = useCallback((e: React.MouseEvent, nodeId: string) => {
        if (activeTool === 'pan' || spacePressed) return;

        e.stopPropagation();

        if (contextMenu) setContextMenu(null);
        setSelectedConnectionId(null);

        const newSelection = new Set(selectedNodeIds);
        if (e.shiftKey) {
            if (newSelection.has(nodeId)) newSelection.delete(nodeId);
            else newSelection.add(nodeId);
        } else {
            if (!newSelection.has(nodeId)) {
                newSelection.clear();
                newSelection.add(nodeId);
            }
        }
        setSelectedNodeIds(newSelection);
        setIsDraggingNode(true);
        setHasDraggedNode(false); // Reset - will be set to true if mouse moves
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    }, [activeTool, spacePressed, contextMenu, selectedNodeIds, setSelectedConnectionId]);

    const handleConnectionMouseDown = useCallback((e: React.MouseEvent<SVGPathElement>, connectionId: string) => {
        if (activeTool === 'pan' || spacePressed) return;
        e.stopPropagation();
        if (contextMenu) setContextMenu(null);
        setSelectedNodeIds(new Set());
        setSelectedConnectionId(connectionId);
    }, [activeTool, spacePressed, contextMenu, setSelectedConnectionId]);

    const startLinking = useCallback((e: React.MouseEvent, nodeId: string, handle: NodeHandleSide) => {
        e.stopPropagation();
        setSelectedConnectionId(null);
        setIsLinking(true);
        isLinkingRef.current = true;
        const { x, y } = screenToCanvas(e.clientX, e.clientY);
        const linkData = { startId: nodeId, startHandle: handle, x, y };
        setTempLink(linkData);
        tempLinkRef.current = linkData;
    }, [screenToCanvas, setSelectedConnectionId]);

    const endLinking = useCallback((e: React.MouseEvent, targetNodeId: string, targetHandle: NodeHandleSide) => {
        // Use refs for reliable access to current linking state
        const currentIsLinking = isLinkingRef.current;
        const currentTempLink = tempLinkRef.current;

        console.log('[endLinking] Called with:', { targetNodeId, targetHandle, currentIsLinking, currentTempLink });

        if (currentIsLinking && currentTempLink) {
            e.stopPropagation();
            console.log('[endLinking] In linking mode, checking if different node...');

            if (currentTempLink.startId !== targetNodeId) {
                console.log('[endLinking] Different node, checking if connection exists...');
                const exists = connectionsRef.current.find(
                    c => c.sourceId === currentTempLink.startId && c.targetId === targetNodeId
                );
                if (!exists) {
                    console.log('[endLinking] Creating new connection!');
                    setConnections(prev => {
                        const next = [...prev, {
                            id: uuidv4(),
                            sourceId: currentTempLink.startId,
                            targetId: targetNodeId,
                            sourceHandle: currentTempLink.startHandle,
                            targetHandle
                        }];
                        connectionsRef.current = next;
                        return next;
                    });
                } else {
                    console.log('[endLinking] Connection already exists');
                }
            } else {
                console.log('[endLinking] Same node, not creating connection');
            }
            // Clear linking state using both state and refs
            console.log('[endLinking] Clearing linking state');
            setIsLinking(false);
            setTempLink(null);
            isLinkingRef.current = false;
            tempLinkRef.current = null;
        } else {
            console.log('[endLinking] Not in linking mode, letting event bubble');
        }
        // If not linking, let the event bubble up to handleMouseUp for selection cleanup
    }, [connectionsRef, setConnections]);

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        const deltaX = e.clientX - lastMousePosRef.current.x;
        const deltaY = e.clientY - lastMousePosRef.current.y;
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };

        if (isPanning) {
            setViewport(prev => ({ ...prev, x: prev.x + deltaX, y: prev.y + deltaY }));
            return;
        }

        if (isBoxSelecting) {
            const { x: currentX, y: currentY } = toCanvasLocalPoint(e.clientX, e.clientY);
            const x = Math.min(dragStartPos.x, currentX);
            const y = Math.min(dragStartPos.y, currentY);
            const width = Math.abs(currentX - dragStartPos.x);
            const height = Math.abs(currentY - dragStartPos.y);

            if (width < BOX_SELECT_ACTIVATION_PX && height < BOX_SELECT_ACTIVATION_PX) {
                setSelectionBox(null);
                return;
            }
            setSelectionBox({ x, y, width, height });
            return;
        }

        if (isDraggingNode && selectedNodeIds.size > 0) {
            // Only update positions if there's actual movement
            if (deltaX !== 0 || deltaY !== 0) {
                setHasDraggedNode(true); // Mark that we actually dragged
                setNodes(prev => prev.map(n => {
                    if (selectedNodeIds.has(n.id)) {
                        return { ...n, x: n.x + deltaX / viewport.zoom, y: n.y + deltaY / viewport.zoom };
                    }
                    return n;
                }));
            }
        }

        // Use refs for reliable linking state check (state updates are async)
        if (isLinkingRef.current && tempLinkRef.current) {
            const coords = screenToCanvas(e.clientX, e.clientY);
            const newTempLink = { ...tempLinkRef.current, x: coords.x, y: coords.y };
            setTempLink(newTempLink);
            tempLinkRef.current = newTempLink;
        }
    }, [isPanning, isBoxSelecting, isDraggingNode, selectedNodeIds, viewport.zoom, dragStartPos, toCanvasLocalPoint, screenToCanvas, setViewport, setNodes]);

    const handleMouseUp = useCallback(() => {
        if (isBoxSelecting && selectionBox) {
            const newSelection = new Set(selectedNodeIds);
            nodes.forEach(node => {
                const screenX = node.x * viewport.zoom + viewport.x;
                const screenY = node.y * viewport.zoom + viewport.y;
                const screenW = node.width * viewport.zoom;
                const screenH = node.height * viewport.zoom;

                // Intersection-based selection: select if rectangles overlap at all
                const nodeRight = screenX + screenW;
                const nodeBottom = screenY + screenH;
                const boxRight = selectionBox.x + selectionBox.width;
                const boxBottom = selectionBox.y + selectionBox.height;

                if (screenX < boxRight && nodeRight > selectionBox.x &&
                    screenY < boxBottom && nodeBottom > selectionBox.y) {
                    newSelection.add(node.id);
                }
            });
            setSelectedNodeIds(newSelection);
        }



        setIsPanning(false);
        setIsDraggingNode(false);
        setHasDraggedNode(false);
        setIsBoxSelecting(false);
        setSelectionBox(null);

        // Note: isLinking cleanup is handled by endLinking when dropping on a node,
        // or here when dropping on empty canvas
        if (isLinking) {
            setIsLinking(false);
            setTempLink(null);
            isLinkingRef.current = false;
            tempLinkRef.current = null;
        }
    }, [isBoxSelecting, selectionBox, nodes, viewport, selectedNodeIds, isLinking, isDraggingNode, hasDraggedNode]);

    return {
        activeTool,
        setActiveTool,
        selectedNodeIds,
        setSelectedNodeIds,
        isPanning,
        isDraggingNode,
        isLinking,
        isBoxSelecting,
        tempLink,
        selectionBox,
        spacePressed,
        contextMenu,
        setContextMenu,
        screenToCanvas,
        toCanvasLocalPoint,
        handleZoomChange,
        handleCanvasMouseDown,
        handleMouseMove,
        handleMouseUp,
        handleContextMenu,
        handleNodeContextMenu,
        handleNodeMouseDown,
        handleConnectionMouseDown,
        startLinking,
        endLinking
    };
};

export default useCanvasInteractions;

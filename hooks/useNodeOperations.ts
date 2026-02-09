import React, { useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { NodeData, NodeType, NodeVersion, NodeHandleSide, ChatToolEventStatus, ChatToolEventKind } from '../types';
import * as Gemini from '../services/geminiService';
import {
    CanvasAspectRatio,
    getNodeDimensionsForRatio,
    normalizeVideoAspectRatio
} from '../utils/canvasUtils';

interface UseNodeOperationsOptions {
    nodesRef: React.MutableRefObject<NodeData[]>;
    connectionsRef: React.MutableRefObject<any[]>;
    setNodes: React.Dispatch<React.SetStateAction<NodeData[]>>;
    setConnections: React.Dispatch<React.SetStateAction<any[]>>;
    setSelectedNodeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
    setHasApiKey: React.Dispatch<React.SetStateAction<boolean | null>>;
    modalData: NodeData | null;
    setModalData: React.Dispatch<React.SetStateAction<NodeData | null>>;
}

interface UseNodeOperationsReturn {
    updateNode: (id: string, updates: Partial<NodeData> | ((prev: NodeData) => Partial<NodeData>)) => void;
    addNode: (type: NodeType, x: number, y: number, prompt?: string, contentUrl?: string) => string;
    addNodeWithAspectRatio: (type: NodeType, x: number, y: number, prompt: string, aspectRatio: CanvasAspectRatio) => string;
    connectNodesIfMissing: (sourceId: string, targetId: string, sourceHandle: NodeHandleSide, targetHandle: NodeHandleSide) => void;
    handleQuickCreate: (sourceNodeId: string, direction: 'top' | 'bottom' | 'left' | 'right') => void;
    handleGenerate: (
        nodeId: string,
        promptOverride?: string,
        aspectRatioOverride?: '1:1' | '16:9' | '9:16',
        telemetry?: {
            onEvent?: (event: { label: string; status: ChatToolEventStatus; detail?: string; kind?: ChatToolEventKind; groupLabel?: string }) => void;
            defaultGroupLabel?: string;
        }
    ) => Promise<boolean>;
    handleCancel: (nodeId: string) => void;
}

export const useNodeOperations = ({
    nodesRef,
    connectionsRef,
    setNodes,
    setConnections,
    setSelectedNodeIds,
    setHasApiKey,
    modalData,
    setModalData
}: UseNodeOperationsOptions): UseNodeOperationsReturn => {

    const abortControllersRef = React.useRef<Map<string, AbortController>>(new Map());

    const updateNode = useCallback((id: string, updates: Partial<NodeData> | ((prev: NodeData) => Partial<NodeData>)) => {
        setNodes(prev => {
            const next = prev.map(n => {
                if (n.id === id) {
                    const newValues = typeof updates === 'function' ? updates(n) : updates;
                    const updatedNode = { ...n, ...newValues };
                    if (modalData && modalData.id === id) setModalData(updatedNode);
                    return updatedNode;
                }
                return n;
            });
            nodesRef.current = next;
            return next;
        });
    }, [setNodes, nodesRef, modalData, setModalData]);

    const addNode = useCallback((type: NodeType, x: number, y: number, prompt: string = '', contentUrl?: string) => {
        const defaultRatio: CanvasAspectRatio = type === NodeType.VIDEO ? '16:9' : '1:1';
        const dimensions = getNodeDimensionsForRatio(defaultRatio);
        const newNode: NodeData = {
            id: uuidv4(),
            type,
            x,
            y,
            width: dimensions.width,
            height: dimensions.height,
            prompt,
            status: 'idle',
            aspectRatio: defaultRatio,
            contentUrl,
            history: contentUrl ? [{ id: uuidv4(), contentUrl, prompt, timestamp: Date.now() }] : []
        };
        setNodes(prev => {
            const next = [...prev, newNode];
            nodesRef.current = next;
            return next;
        });
        return newNode.id;
    }, [setNodes, nodesRef]);

    const addNodeWithAspectRatio = useCallback((
        type: NodeType,
        x: number,
        y: number,
        prompt: string,
        aspectRatio: CanvasAspectRatio
    ) => {
        const normalizedRatio: CanvasAspectRatio =
            type === NodeType.VIDEO ? normalizeVideoAspectRatio(aspectRatio) : aspectRatio;
        const nodeId = addNode(type, x, y, prompt);
        const dimensions = getNodeDimensionsForRatio(normalizedRatio);
        updateNode(nodeId, {
            aspectRatio: normalizedRatio,
            width: dimensions.width,
            height: dimensions.height
        });
        return nodeId;
    }, [addNode, updateNode]);

    const connectNodesIfMissing = useCallback((
        sourceId: string,
        targetId: string,
        sourceHandle: NodeHandleSide,
        targetHandle: NodeHandleSide
    ) => {
        if (sourceId === targetId) return;
        setConnections(prev => {
            const exists = prev.some(
                connection =>
                    connection.sourceId === sourceId &&
                    connection.targetId === targetId &&
                    (connection.sourceHandle || 'right') === sourceHandle &&
                    (connection.targetHandle || 'left') === targetHandle
            );
            if (exists) return prev;
            const next = [
                ...prev,
                {
                    id: uuidv4(),
                    sourceId,
                    targetId,
                    sourceHandle,
                    targetHandle
                }
            ];
            connectionsRef.current = next;
            return next;
        });
    }, [setConnections, connectionsRef]);

    const handleQuickCreate = useCallback((sourceNodeId: string, direction: 'top' | 'bottom' | 'left' | 'right') => {
        const sourceNode = nodesRef.current.find(n => n.id === sourceNodeId);
        if (!sourceNode) return;

        const gap = 100;
        const newNodeId = uuidv4();
        const inheritedRatio: CanvasAspectRatio = sourceNode.aspectRatio || '1:1';
        const inheritedDimensions = getNodeDimensionsForRatio(inheritedRatio);

        let newX = sourceNode.x;
        let newY = sourceNode.y;
        if (direction === 'right') newX = sourceNode.x + sourceNode.width + gap;
        else if (direction === 'left') newX = sourceNode.x - inheritedDimensions.width - gap;
        else if (direction === 'bottom') newY = sourceNode.y + sourceNode.height + gap;
        else if (direction === 'top') newY = sourceNode.y - inheritedDimensions.height - gap;

        const newNode: NodeData = {
            id: newNodeId,
            type: NodeType.IMAGE,
            x: newX,
            y: newY,
            width: inheritedDimensions.width,
            height: inheritedDimensions.height,
            prompt: '',
            status: 'idle',
            history: [],
            aspectRatio: inheritedRatio
        };

        setNodes(prev => {
            const next = [...prev, newNode];
            nodesRef.current = next;
            return next;
        });

        // Always: originalNode (source) → newNode (target)
        // This ensures the new node always shows the original as its source preview
        const sourceId = sourceNodeId;
        const targetId = newNodeId;
        let sourceHandle: NodeHandleSide;
        let targetHandle: NodeHandleSide;

        // Set handles based on direction for proper visual connection
        switch (direction) {
            case 'right':
                sourceHandle = 'right';
                targetHandle = 'left';
                break;
            case 'left':
                sourceHandle = 'left';
                targetHandle = 'right';
                break;
            case 'bottom':
                sourceHandle = 'bottom';
                targetHandle = 'top';
                break;
            case 'top':
                sourceHandle = 'top';
                targetHandle = 'bottom';
                break;
        }

        setConnections(prev => {
            const next = [...prev, { id: uuidv4(), sourceId, targetId, sourceHandle, targetHandle }];
            connectionsRef.current = next;
            return next;
        });

        setSelectedNodeIds(new Set());
    }, [nodesRef, setNodes, setConnections, connectionsRef, setSelectedNodeIds]);

    const handleCancel = useCallback((nodeId: string) => {
        const controller = abortControllersRef.current.get(nodeId);
        if (controller) {
            controller.abort();
            abortControllersRef.current.delete(nodeId);
            updateNode(nodeId, { status: 'idle' });
        }
    }, [updateNode]);

    const handleGenerate = useCallback(async (
        nodeId: string,
        promptOverride?: string,
        aspectRatioOverride?: '1:1' | '16:9' | '9:16',
        telemetry?: {
            onEvent?: (event: { label: string; status: ChatToolEventStatus; detail?: string; kind?: ChatToolEventKind; groupLabel?: string }) => void;
            defaultGroupLabel?: string;
        }
    ): Promise<boolean> => {
        let node = nodesRef.current.find(n => n.id === nodeId);
        if (!node) return false;

        // Cancel previous generation if any
        if (abortControllersRef.current.has(nodeId)) {
            abortControllersRef.current.get(nodeId)?.abort();
            abortControllersRef.current.delete(nodeId);
        }

        const controller = new AbortController();
        abortControllersRef.current.set(nodeId, controller);
        const signal = controller.signal;

        const emitToolEvent = (
            label: string,
            status: ChatToolEventStatus,
            detail?: string,
            kind: ChatToolEventKind = 'generate'
        ) => {
            telemetry?.onEvent?.({
                label,
                status,
                detail,
                kind,
                groupLabel: telemetry?.defaultGroupLabel
            });
        };

        const promptToUse = promptOverride !== undefined ? promptOverride : node.prompt;
        const ratioToUse = (aspectRatioOverride !== undefined ? aspectRatioOverride : node.aspectRatio) as CanvasAspectRatio | undefined;

        if (!promptToUse) return false;

        const requestedRatio: CanvasAspectRatio =
            ratioToUse || (node.type === NodeType.VIDEO ? '16:9' : '1:1');
        const normalizedInitialRatio: CanvasAspectRatio =
            node.type === NodeType.VIDEO ? normalizeVideoAspectRatio(requestedRatio) : requestedRatio;
        const initialDimensions = getNodeDimensionsForRatio(normalizedInitialRatio);

        const resolveNodeReference = (reference?: string): NodeData | undefined => {
            if (!reference) return undefined;
            const normalized = reference.replace(/^@?Frame-/i, '').trim().toLowerCase();
            if (!normalized) return undefined;

            return (
                nodesRef.current.find(n => n.id.toLowerCase() === normalized) ||
                nodesRef.current.find(n => n.id.toLowerCase().startsWith(normalized)) ||
                nodesRef.current.find(n => n.id.substring(0, 4).toLowerCase() === normalized.substring(0, 4))
            );
        };

        const mentionedNodes: NodeData[] = [];
        for (const match of promptToUse.matchAll(/@Frame-([a-zA-Z0-9]+)/gi)) {
            const resolved = resolveNodeReference(match[1]);
            if (resolved?.contentUrl && !mentionedNodes.some(existing => existing.id === resolved.id)) {
                mentionedNodes.push(resolved);
            }
        }

        updateNode(nodeId, {
            status: 'loading',
            error: undefined,
            prompt: promptToUse,
            aspectRatio: normalizedInitialRatio,
            width: initialDimensions.width,
            height: initialDimensions.height
        });

        try {
            emitToolEvent('Classifying prompt', 'running', 'Deciding whether to render an image or video.', 'plan');
            const detectedType = await Gemini.classifyPrompt(promptToUse); // Note: Classify doesn't support signal yet, but it's fast.

            if (signal.aborted) throw new Error('Operation aborted');

            emitToolEvent('Classification complete', 'completed', `Detected ${detectedType.toLowerCase()} output.`, 'plan');

            const classifiedRatio: CanvasAspectRatio =
                detectedType === NodeType.VIDEO
                    ? normalizeVideoAspectRatio(requestedRatio)
                    : requestedRatio;
            const classifiedDimensions = getNodeDimensionsForRatio(classifiedRatio);
            const currentType = detectedType;

            updateNode(nodeId, {
                type: currentType,
                width: classifiedDimensions.width,
                height: classifiedDimensions.height,
                aspectRatio: classifiedRatio,
                // Do NOT nuke previewImageUrl if switching types, might be needed for transitions
                previewImageUrl: node.previewImageUrl
            });

            if (currentType === NodeType.IMAGE) {
                const incomingEdges = connectionsRef.current.filter(c => c.targetId === nodeId);

                // Collect all connected source nodes
                const connectedSourceNodes: NodeData[] = [];
                for (const edge of incomingEdges) {
                    const sourceNode = nodesRef.current.find(n => n.id === edge.sourceId);
                    if (sourceNode?.contentUrl) {
                        connectedSourceNodes.push(sourceNode);
                    }
                }

                // Also add explicitly mentioned @Frame nodes
                for (const mn of mentionedNodes) {
                    if (mn.contentUrl && !connectedSourceNodes.some(n => n.id === mn.id)) {
                        connectedSourceNodes.push(mn);
                    }
                }

                // Build available nodes with image data for intent parsing
                const availableNodes = connectedSourceNodes.map(n => ({
                    id: n.id,
                    label: `Frame-${n.id.substring(0, 4)}`,
                    imageData: n.type === NodeType.VIDEO
                        ? n.previewImageUrl
                        : (n.contentUrl?.startsWith('data:') ? n.contentUrl : undefined)
                }));

                // Parse style intent to understand base vs style
                let baseNode: NodeData | undefined;
                let styleNode: NodeData | undefined;

                if (connectedSourceNodes.length >= 2 && availableNodes.some(n => n.imageData)) {
                    try {
                        emitToolEvent('Analyzing prompt intent', 'running', 'Understanding which image is base vs style.', 'plan');
                        const styleIntent = await Gemini.parseStyleIntent(promptToUse, availableNodes);

                        if (signal.aborted) throw new Error('Operation aborted');

                        if (styleIntent.baseNodeId) {
                            baseNode = connectedSourceNodes.find(n =>
                                n.id === styleIntent.baseNodeId ||
                                n.id.toLowerCase().startsWith(styleIntent.baseNodeId?.toLowerCase() || '')
                            );
                        }
                        if (styleIntent.styleNodeId) {
                            styleNode = connectedSourceNodes.find(n =>
                                n.id === styleIntent.styleNodeId ||
                                n.id.toLowerCase().startsWith(styleIntent.styleNodeId?.toLowerCase() || '')
                            );
                        }

                        emitToolEvent('Intent parsed', 'completed',
                            baseNode && styleNode
                                ? `Base: Frame-${baseNode.id.substring(0, 4)}, Style: Frame-${styleNode.id.substring(0, 4)}`
                                : 'Could not fully determine intent, using defaults.',
                            'plan'
                        );
                    } catch (e) {
                        if ((e as Error).message === 'Operation aborted') throw e;
                        // If parsing fails, continue with fallback logic
                    }
                }

                // Build reference images with intent-aware labels
                const referenceImages: { url: string; label: string }[] = [];

                // Add base image first (if identified)
                if (baseNode?.contentUrl) {
                    referenceImages.push({
                        url: baseNode.contentUrl,
                        label: 'Base subject to modify'
                    });
                }

                // Add style image second (if identified)
                if (styleNode?.contentUrl && styleNode.id !== baseNode?.id) {
                    referenceImages.push({
                        url: styleNode.contentUrl,
                        label: 'Style reference to apply'
                    });
                }

                // Add any remaining connected nodes that weren't classified
                for (const sourceNode of connectedSourceNodes) {
                    if (sourceNode.contentUrl &&
                        sourceNode.id !== baseNode?.id &&
                        sourceNode.id !== styleNode?.id &&
                        !referenceImages.some(r => r.url === sourceNode.contentUrl)) {
                        referenceImages.push({
                            url: sourceNode.contentUrl,
                            label: `Additional reference (Frame-${sourceNode.id.substring(0, 4)})`
                        });
                    }
                }

                // If no intent was parsed but we have connected sources, use first as primary
                if (referenceImages.length === 0 && connectedSourceNodes.length > 0) {
                    for (let i = 0; i < connectedSourceNodes.length; i++) {
                        const sourceNode = connectedSourceNodes[i];
                        if (sourceNode.contentUrl) {
                            referenceImages.push({
                                url: sourceNode.contentUrl,
                                label: i === 0 ? 'Primary reference' : `Reference ${i + 1}`
                            });
                        }
                    }
                }

                // Add node's own content if editing existing
                if (node.contentUrl && !referenceImages.some(r => r.url === node.contentUrl)) {
                    referenceImages.unshift({
                        url: node.contentUrl,
                        label: 'Current content to edit'
                    });
                }

                emitToolEvent(
                    `Generating image for Frame-${nodeId.substring(0, 4)}`,
                    'running',
                    referenceImages.length > 0
                        ? `Using ${referenceImages.length} reference image(s).`
                        : 'Creating from prompt only.',
                    'generate'
                );

                const url = await Gemini.generateImage(
                    promptToUse,
                    referenceImages.length > 0 ? referenceImages : undefined,
                    ratioToUse || '1:1',
                    signal
                );

                updateNode(nodeId, (prev) => {
                    const newVersion: NodeVersion = {
                        id: uuidv4(),
                        contentUrl: url,
                        contentAssetId: undefined,
                        previewImageUrl: undefined,
                        prompt: promptToUse,
                        timestamp: Date.now()
                    };
                    return {
                        type: NodeType.IMAGE,
                        status: 'completed',
                        contentUrl: url,
                        contentAssetId: undefined,
                        previewImageUrl: undefined,
                        history: [...(prev.history || []), newVersion]
                    };
                });
                emitToolEvent(`Created Frame-${nodeId.substring(0, 4)}`, 'completed', 'Image generation finished.', 'generate');

            } else if (currentType === NodeType.VIDEO) {
                const incomingEdges = connectionsRef.current.filter(c => c.targetId === nodeId);

                const incomingNodes = incomingEdges
                    .map(edge => nodesRef.current.find(n => n.id === edge.sourceId))
                    .filter((n): n is NodeData => Boolean(n?.contentUrl));

                let startSourceNode: NodeData | undefined = mentionedNodes[0];
                let endSourceNode: NodeData | undefined =
                    mentionedNodes.length > 1 ? mentionedNodes[mentionedNodes.length - 1] : mentionedNodes[1];

                // Helper function to detect user's explicit role designation for a frame
                const detectFrameRole = (frameRef: string, prompt: string): 'start' | 'end' | undefined => {
                    const lowerPrompt = prompt.toLowerCase();
                    const lowerRef = frameRef.toLowerCase();

                    // Patterns for start frame designation
                    const startPatterns = [
                        new RegExp(`${lowerRef}[^.]*(?:as the start|as start|is the start|start frame|starting frame|beginning|begin with|start with)`, 'i'),
                        new RegExp(`(?:start with|begin with|starting from|use .* as the start|use .* as start)[^.]*${lowerRef}`, 'i'),
                        new RegExp(`${lowerRef}[^.]*(?:first frame|at the beginning)`, 'i'),
                    ];

                    // Patterns for end frame designation  
                    const endPatterns = [
                        new RegExp(`${lowerRef}[^.]*(?:as the end|as end|is the end|end frame|ending frame|last frame|final frame|finish with|end with)`, 'i'),
                        new RegExp(`(?:end with|finish with|ending at|ending with|use .* as the end|use .* as end)[^.]*${lowerRef}`, 'i'),
                        new RegExp(`${lowerRef}[^.]*(?:at the end|as the last)`, 'i'),
                    ];

                    for (const pattern of startPatterns) {
                        if (pattern.test(lowerPrompt)) return 'start';
                    }
                    for (const pattern of endPatterns) {
                        if (pattern.test(lowerPrompt)) return 'end';
                    }
                    return undefined;
                };

                // Always try to parse video intent for better understanding
                if (!startSourceNode || !endSourceNode) {
                    // Build available nodes with image data for visual understanding
                    // Also detect user-designated roles from the prompt
                    const availableNodes = nodesRef.current
                        .filter(n => n.contentUrl)
                        .map(n => {
                            const frameLabel = `Frame-${n.id.substring(0, 4)}`;
                            const shortId = n.id.substring(0, 4);

                            // Check if user explicitly designated this frame as start or end
                            let userDesignatedRole: 'start' | 'end' | undefined = undefined;

                            // Check for @Frame-XXXX mentions with role designation
                            if (promptToUse.includes(`@${frameLabel}`) || promptToUse.includes(`@Frame-${shortId}`)) {
                                userDesignatedRole = detectFrameRole(`@${frameLabel}`, promptToUse)
                                    || detectFrameRole(`@Frame-${shortId}`, promptToUse);
                            }

                            // Also check for general frame references without @
                            if (!userDesignatedRole && (promptToUse.includes(frameLabel) || promptToUse.includes(`Frame-${shortId}`))) {
                                userDesignatedRole = detectFrameRole(frameLabel, promptToUse)
                                    || detectFrameRole(`Frame-${shortId}`, promptToUse);
                            }

                            return {
                                id: n.id,
                                label: frameLabel,
                                // Use preview image for videos, contentUrl for images (if it's a data URL)
                                imageData: n.type === NodeType.VIDEO
                                    ? n.previewImageUrl
                                    : (n.contentUrl?.startsWith('data:') ? n.contentUrl : undefined),
                                userDesignatedRole
                            };
                        });

                    emitToolEvent('Analyzing frame intent', 'running', 'Understanding which frame is start vs end.', 'plan');
                    const intent = await Gemini.parseVideoIntent(promptToUse, availableNodes);

                    if (signal.aborted) throw new Error('Operation aborted');

                    if (!startSourceNode && intent.startNodeId) {
                        const resolved = resolveNodeReference(intent.startNodeId);
                        if (resolved?.contentUrl) startSourceNode = resolved;
                    }
                    if (!endSourceNode && intent.endNodeId) {
                        const resolved = resolveNodeReference(intent.endNodeId);
                        if (resolved?.contentUrl) endSourceNode = resolved;
                    }

                    emitToolEvent('Frame intent parsed', 'completed',
                        startSourceNode && endSourceNode
                            ? `Start: Frame-${startSourceNode.id.substring(0, 4)}, End: Frame-${endSourceNode.id.substring(0, 4)}`
                            : startSourceNode
                                ? `Start: Frame-${startSourceNode.id.substring(0, 4)}, End: not specified`
                                : 'Using default frame order.',
                        'plan'
                    );
                }

                if (!startSourceNode && incomingNodes.length > 0) {
                    startSourceNode = incomingNodes[0];
                }
                if (!endSourceNode && incomingNodes.length > 1) {
                    endSourceNode = incomingNodes[1];
                }

                if (startSourceNode && !endSourceNode && startSourceNode.type === NodeType.VIDEO) {
                    endSourceNode = startSourceNode;
                }

                if (!startSourceNode && node.contentUrl) {
                    startSourceNode = node;
                }
                if (!endSourceNode && startSourceNode?.type === NodeType.VIDEO) {
                    // If the start source is a video, we do NOT want to set endSourceNode automatically 
                    // unless explicitly requested, because Veo doesn't support start+end frames + video input simultaneously well
                    // or it might be confusing. For now, let's keep it simple: 
                    // If video input is present, we rely on that.
                }

                const startImg = startSourceNode?.contentUrl;
                // If startSourceNode is a video, we pass its contentUrl (which is the video blob/url) 
                // directly to generateVideo. The service handles the mime type check.
                const endImg = endSourceNode?.contentUrl;

                const effectiveRatio: '16:9' | '9:16' | '1:1' =
                    (detectedType !== node.type && detectedType === NodeType.VIDEO && ratioToUse === '1:1')
                        ? '16:9'
                        : (ratioToUse || '16:9');

                emitToolEvent(
                    `Generating video for Frame-${nodeId.substring(0, 4)}`,
                    'running',
                    'Rendering a video clip from selected frame references.',
                    'generate'
                );
                const url = await Gemini.generateVideo(promptToUse, startImg, endImg, effectiveRatio, signal);
                const previewImageUrl = await Gemini.extractVideoPreviewFrame(url, 0.18);

                updateNode(nodeId, (prev) => {
                    const newVersion: NodeVersion = {
                        id: uuidv4(),
                        contentUrl: url,
                        contentAssetId: undefined,
                        previewImageUrl,
                        prompt: promptToUse,
                        timestamp: Date.now()
                    };
                    return {
                        type: NodeType.VIDEO,
                        status: 'completed',
                        contentUrl: url,
                        contentAssetId: undefined,
                        previewImageUrl,
                        history: [...(prev.history || []), newVersion]
                    };
                });
                emitToolEvent(`Created video Frame-${nodeId.substring(0, 4)}`, 'completed', 'Video generation finished.', 'generate');
            }
            abortControllersRef.current.delete(nodeId);
            return true;
        } catch (e: any) {
            if (abortControllersRef.current.has(nodeId)) {
                abortControllersRef.current.delete(nodeId);
            }

            if ((e.message === 'Operation aborted') || signal.aborted) {
                // Already handled by handleCancel regarding status, but if it came from here, ensure status is idle
                updateNode(nodeId, { status: 'idle' });
                emitToolEvent('Generation cancelled', 'completed', 'Generation was cancelled by user.', 'generate');
                return false;
            }

            const errorMsg = e.message || JSON.stringify(e);
            if (errorMsg.includes("PERMISSION_DENIED") || errorMsg.includes("403") || errorMsg.includes("Requested entity was not found")) {
                setHasApiKey(false);
                updateNode(nodeId, { status: 'error', error: "Permission Denied. Please select API Key." });
                emitToolEvent('Generation failed', 'error', 'Permission denied. API key selection is required.', 'generate');
                return false;
            }
            updateNode(nodeId, { status: 'error', error: e.message });
            emitToolEvent('Generation failed', 'error', e.message || 'Unknown error', 'generate');
            alert(`Generation failed: ${e.message}`);
            return false;
        }
    }, [nodesRef, connectionsRef, updateNode, setHasApiKey]);

    return {
        updateNode,
        addNode,
        addNodeWithAspectRatio,
        connectNodesIfMissing,
        handleQuickCreate,
        handleGenerate,
        handleCancel
    };
};

export default useNodeOperations;

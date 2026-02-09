import React, { useState, useRef, useEffect, useCallback } from 'react';
import { NodeData, Connection, Viewport } from '../types';
import {
    saveProjectData,
    loadProjectDataResolved,
    getProjectMetadata,
    renameProject,
    ProjectData,
    getProjectViewState,
    saveProjectViewState,
    getProjectRouteById
} from '../services/storageService';
import { captureCanvasThumbnail } from '../utils/thumbnailCapture';

interface UseProjectPersistenceOptions {
    projectId: string;
    canvasRef: React.RefObject<HTMLDivElement>;
}

interface UseProjectPersistenceReturn {
    // State
    nodes: NodeData[];
    connections: Connection[];
    viewport: Viewport;
    projectName: string;
    isLoaded: boolean;
    setNodes: React.Dispatch<React.SetStateAction<NodeData[]>>;
    setConnections: React.Dispatch<React.SetStateAction<Connection[]>>;
    setViewport: React.Dispatch<React.SetStateAction<Viewport>>;
    setProjectName: React.Dispatch<React.SetStateAction<string>>;

    // Refs
    nodesRef: React.MutableRefObject<NodeData[]>;
    connectionsRef: React.MutableRefObject<Connection[]>;

    // Actions
    flushSave: () => Promise<void>;
    refreshProjectThumbnail: () => Promise<void>;
    handleBack: (onBack: () => void) => Promise<void>;
    handleNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    handleNameBlur: () => void;
    handleNameKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}

export const useProjectPersistence = ({
    projectId,
    canvasRef
}: UseProjectPersistenceOptions): UseProjectPersistenceReturn => {
    // --- State ---
    const [nodes, setNodes] = useState<NodeData[]>([]);
    const [connections, setConnections] = useState<Connection[]>([]);
    const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
    const [isLoaded, setIsLoaded] = useState(false);
    const [projectName, setProjectName] = useState("Untitled Project");

    // --- Refs ---
    const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const thumbnailCaptureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const latestSnapshotRef = useRef<ProjectData | null>(null);
    const latestThumbnailRef = useRef<string | undefined>(undefined);
    const saveInFlightRef = useRef(false);
    const saveQueuedRef = useRef(false);
    const thumbnailCapturePromiseRef = useRef<Promise<void> | null>(null);
    const resolvedObjectUrlsRef = useRef<string[]>([]);
    const nodesRef = useRef<NodeData[]>([]);
    const connectionsRef = useRef<Connection[]>([]);

    // --- Thumbnail Capture ---
    const refreshProjectThumbnail = useCallback(async () => {
        if (thumbnailCapturePromiseRef.current) {
            await thumbnailCapturePromiseRef.current;
            return;
        }

        thumbnailCapturePromiseRef.current = (async () => {
            const nextThumbnail = await captureCanvasThumbnail(canvasRef.current);
            if (nextThumbnail) {
                latestThumbnailRef.current = nextThumbnail;
            }
        })();

        try {
            await thumbnailCapturePromiseRef.current;
        } finally {
            thumbnailCapturePromiseRef.current = null;
        }
    }, [canvasRef]);

    // --- Flush Save ---
    const flushSave = useCallback(async () => {
        if (!isLoaded || !latestSnapshotRef.current) return;

        if (saveInFlightRef.current) {
            saveQueuedRef.current = true;
            return;
        }

        do {
            saveQueuedRef.current = false;
            const snapshot = latestSnapshotRef.current;
            if (!snapshot) return;
            saveInFlightRef.current = true;
            try {
                await saveProjectData(projectId, snapshot, latestThumbnailRef.current);
            } finally {
                saveInFlightRef.current = false;
            }
        } while (saveQueuedRef.current);
    }, [isLoaded, projectId]);

    // --- Sync Project Route ---
    const syncProjectRoute = useCallback(() => {
        const nextPath = getProjectRouteById(projectId);
        if (window.location.pathname !== nextPath) {
            window.history.replaceState({ projectId }, '', nextPath);
        }
    }, [projectId]);

    // --- Load Data Effect ---
    useEffect(() => {
        let cancelled = false;
        setIsLoaded(false);
        latestSnapshotRef.current = null;
        latestThumbnailRef.current = undefined;
        latestThumbnailRef.current = undefined;

        const loadData = async () => {
            resolvedObjectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
            resolvedObjectUrlsRef.current = [];

            const resolved = await loadProjectDataResolved(projectId);
            const metadata = getProjectMetadata(projectId);

            if (cancelled) {
                resolved?.objectUrls.forEach(url => URL.revokeObjectURL(url));
                return;
            }

            if (resolved) {
                setNodes(resolved.data.nodes);
                setConnections(resolved.data.connections);
                setViewport(resolved.data.viewport);
                resolvedObjectUrlsRef.current = resolved.objectUrls;
            } else {
                setNodes([]);
                setConnections([]);
                setViewport({ x: 0, y: 0, zoom: 1 });
            }

            if (metadata) {
                setProjectName(metadata.name);
            } else {
                setProjectName('Untitled Project');
            }

            setIsLoaded(true);
        };

        void loadData();

        return () => {
            cancelled = true;
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
            if (thumbnailCaptureTimeoutRef.current) clearTimeout(thumbnailCaptureTimeoutRef.current);
            resolvedObjectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
            resolvedObjectUrlsRef.current = [];
        };
    }, [projectId]);

    // --- Sync Route on Load ---
    useEffect(() => {
        if (!isLoaded) return;
        syncProjectRoute();
    }, [isLoaded, syncProjectRoute]);

    // --- Keep Refs in Sync ---
    useEffect(() => {
        if (!isLoaded) return;
        latestSnapshotRef.current = { nodes, connections, viewport };
    }, [nodes, connections, viewport, isLoaded]);

    useEffect(() => {
        nodesRef.current = nodes;
    }, [nodes]);

    useEffect(() => {
        connectionsRef.current = connections;
    }, [connections]);

    // --- Thumbnail Capture Debounce ---
    useEffect(() => {
        if (!isLoaded) return;

        if (thumbnailCaptureTimeoutRef.current) clearTimeout(thumbnailCaptureTimeoutRef.current);
        thumbnailCaptureTimeoutRef.current = setTimeout(() => {
            void refreshProjectThumbnail();
        }, 500);

        return () => {
            if (thumbnailCaptureTimeoutRef.current) clearTimeout(thumbnailCaptureTimeoutRef.current);
        };
    }, [nodes, connections, viewport, isLoaded, refreshProjectThumbnail]);

    // --- Auto Save ---
    useEffect(() => {
        if (!isLoaded) return;

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

        saveTimeoutRef.current = setTimeout(() => {
            void flushSave();
        }, 200);

        return () => {
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        };
    }, [nodes, connections, viewport, isLoaded, flushSave]);

    // --- Flush on Hide ---
    useEffect(() => {
        if (!isLoaded) return;

        const flushOnHide = () => {
            latestSnapshotRef.current = { nodes, connections, viewport };
            void flushSave();
        };

        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                flushOnHide();
            }
        };

        window.addEventListener('beforeunload', flushOnHide);
        window.addEventListener('pagehide', flushOnHide);
        document.addEventListener('visibilitychange', onVisibilityChange);

        return () => {
            window.removeEventListener('beforeunload', flushOnHide);
            window.removeEventListener('pagehide', flushOnHide);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [isLoaded, nodes, connections, viewport, flushSave]);

    // --- Handlers ---
    const handleBack = useCallback(async (onBack: () => void) => {
        latestSnapshotRef.current = { nodes, connections, viewport };
        await refreshProjectThumbnail();
        await flushSave();
        onBack();
    }, [nodes, connections, viewport, refreshProjectThumbnail, flushSave]);

    const handleNameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        setProjectName(e.target.value);
    }, []);

    const handleNameBlur = useCallback(() => {
        renameProject(projectId, projectName);
        const metadata = getProjectMetadata(projectId);
        if (metadata) {
            setProjectName(metadata.name);
        }
        syncProjectRoute();
    }, [projectId, projectName, syncProjectRoute]);

    const handleNameKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.currentTarget.blur();
        }
    }, []);



    return {
        nodes,
        connections,
        viewport,
        projectName,
        isLoaded,
        setNodes,
        setConnections,
        setViewport,
        setProjectName,
        nodesRef,
        connectionsRef,
        flushSave,
        refreshProjectThumbnail,
        handleBack,
        handleNameChange,
        handleNameBlur,
        handleNameKeyDown
    };
};

export default useProjectPersistence;

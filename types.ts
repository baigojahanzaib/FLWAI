
export enum NodeType {
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
}

export interface NodeVersion {
  id: string;
  contentUrl: string;
  contentAssetId?: string;
  previewImageUrl?: string;
  prompt: string;
  timestamp: number;
}

export interface NodeData {
  id: string;
  type: NodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  contentUrl?: string; // URL for image or video (current)
  contentAssetId?: string;
  previewImageUrl?: string;
  prompt: string;
  status: 'idle' | 'loading' | 'completed' | 'error';
  error?: string;
  // For videos, we might store aspect ratio or specific configs
  aspectRatio?: '16:9' | '9:16' | '1:1';
  history?: NodeVersion[];
}

export type NodeHandleSide = 'top' | 'right' | 'bottom' | 'left';

export interface Connection {
  id: string;
  sourceId: string;
  targetId: string;
  sourceHandle?: NodeHandleSide;
  targetHandle?: NodeHandleSide;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface WorkflowGenerationResponse {
  nodes: {
    type: string; // 'image' or 'video'
    prompt: string;
    id: string;
    x: number;
    y: number;
  }[];
  connections: {
    sourceId: string;
    targetId: string;
  }[];
}

export type ChatRole = 'user' | 'ai';

export type ChatToolEventStatus = 'pending' | 'running' | 'completed' | 'error';

export type ChatToolEventKind =
  | 'plan'
  | 'create'
  | 'generate'
  | 'connect'
  | 'delete'
  | 'system';

export interface ChatToolEvent {
  id: string;
  label: string;
  detail?: string;
  status: ChatToolEventStatus;
  kind?: ChatToolEventKind;
  groupLabel?: string;
  createdAt: number;
}

export interface ChatThinkingSegment {
  id: string;
  text: string;
  startedAt: number;
  endedAt?: number;
  isStreaming?: boolean;
}

export interface ChatThinkingBlock {
  isCollapsed: boolean;
  segments: ChatThinkingSegment[];
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  thinking?: ChatThinkingBlock;
  toolEvents?: ChatToolEvent[];
}

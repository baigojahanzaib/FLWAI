import { NodeData, NodeType } from '../types';

// --- Types ---
export type CanvasAspectRatio = '1:1' | '16:9' | '9:16';
export type VideoAspectRatio = '16:9' | '9:16';

// --- Coordinate Helpers ---
export const screenToCanvas = (
  sx: number,
  sy: number,
  canvasRect: DOMRect | null,
  viewport: { x: number; y: number; zoom: number }
) => {
  const offsetX = canvasRect ? canvasRect.left : 0;
  const offsetY = canvasRect ? canvasRect.top : 0;
  return {
    x: (sx - offsetX - viewport.x) / viewport.zoom,
    y: (sy - offsetY - viewport.y) / viewport.zoom
  };
};

export const toCanvasLocalPoint = (
  sx: number,
  sy: number,
  canvasRect: DOMRect | null
) => ({
  x: sx - (canvasRect?.left ?? 0),
  y: sy - (canvasRect?.top ?? 0)
});

// --- Parsing Helpers ---
export const parsePositiveInteger = (value: string): number | null => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export const parseNonNegativeNumber = (value: string, fallback: number): number => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

// --- Aspect Ratio Helpers ---
export const getNodeDimensionsForRatio = (ratio: CanvasAspectRatio) => ({
  width: ratio === '16:9' ? 640 : ratio === '1:1' ? 480 : 320,
  height: ratio === '16:9' ? 360 : ratio === '9:16' ? 569 : 480
});

export const normalizeVideoAspectRatio = (ratio: CanvasAspectRatio | undefined): VideoAspectRatio =>
  ratio === '9:16' ? '9:16' : '16:9';

export const toCanvasAspectRatio = (value?: string): CanvasAspectRatio | undefined => {
  if (value === '1:1' || value === '16:9' || value === '9:16') return value;
  return undefined;
};

// --- Video Sequence Helpers ---
export const isAffirmativeSequenceReply = (text: string) =>
  /^(?:yes|y|yeah|yep|go ahead|proceed|continue|do it|run it|generate|start now|ship it)\b/i.test(
    text.trim()
  );

export const isNegativeSequenceReply = (text: string) =>
  /^(?:no|n|cancel|stop|not now|hold|pause|skip)\b/i.test(text.trim());

export const isLikelyVideoPlanningPrompt = (text: string) =>
  /\b(video|clip|trailer|promo|promotional|film|movie|storyboard|sequence)\b/i.test(text);

// --- Node Reference Resolution ---
export const resolveNodeByReference = (
  value: string | undefined,
  nodes: NodeData[]
): NodeData | undefined => {
  if (!value) return undefined;
  const normalized = String(value).trim().toLowerCase().replace(/^@?frame-/, '');
  if (!normalized) return undefined;
  return (
    nodes.find(node => node.id.toLowerCase() === normalized) ||
    nodes.find(node => node.id.toLowerCase().startsWith(normalized)) ||
    nodes.find(node => node.id.substring(0, 4).toLowerCase() === normalized.substring(0, 4))
  );
};

// --- Thinking Tag Extraction ---
export const extractThinkingTag = (text: string): { cleanedText: string; thinkingText?: string } => {
  const matches = [...text.matchAll(/<thinking>([\s\S]*?)<\/thinking>/gi)];
  if (matches.length === 0) {
    return { cleanedText: text.trim() };
  }
  const thinkingText = matches
    .map(match => match[1]?.trim() || '')
    .filter(Boolean)
    .join('\n\n')
    .trim();
  const cleanedText = text.replace(/<thinking>[\s\S]*?<\/thinking>/gi, '').trim();
  return { cleanedText, thinkingText: thinkingText || undefined };
};

// --- Grid Arrangement ---
export const calculateGridLayout = (
  nodes: NodeData[],
  options: {
    gridColsInput: string;
    gridRowsInput: string;
    gridGapXInput: string;
    gridGapYInput: string;
  }
) => {
  const selected = [...nodes].sort((a, b) => (a.y - b.y) || (a.x - b.x));
  if (selected.length === 0) return null;

  const count = selected.length;
  const requestedCols = parsePositiveInteger(options.gridColsInput);
  const requestedRows = parsePositiveInteger(options.gridRowsInput);

  let cols = requestedCols ?? 0;
  let rows = requestedRows ?? 0;

  if (!cols && !rows) {
    cols = Math.ceil(Math.sqrt(count));
    rows = Math.ceil(count / cols);
  } else if (!cols && rows) {
    cols = Math.ceil(count / rows);
  } else if (cols && !rows) {
    rows = Math.ceil(count / cols);
  } else if (cols && rows && cols * rows < count) {
    rows = Math.ceil(count / cols);
  }

  cols = Math.max(1, cols);
  rows = Math.max(1, rows);

  const gapX = parseNonNegativeNumber(options.gridGapXInput, 40);
  const gapY = parseNonNegativeNumber(options.gridGapYInput, 40);

  const startX = Math.min(...selected.map(n => n.x));
  const startY = Math.min(...selected.map(n => n.y));

  const items = selected.map((node, index) => ({
    node,
    col: index % cols,
    row: Math.floor(index / cols),
  }));

  const colWidths = Array.from({ length: cols }, () => 0);
  const rowHeights = Array.from({ length: rows }, () => 0);

  items.forEach(item => {
    colWidths[item.col] = Math.max(colWidths[item.col], item.node.width);
    rowHeights[item.row] = Math.max(rowHeights[item.row], item.node.height);
  });

  const colOffsets = Array.from({ length: cols }, () => 0);
  const rowOffsets = Array.from({ length: rows }, () => 0);

  for (let i = 1; i < cols; i += 1) {
    colOffsets[i] = colOffsets[i - 1] + colWidths[i - 1] + gapX;
  }
  for (let i = 1; i < rows; i += 1) {
    rowOffsets[i] = rowOffsets[i - 1] + rowHeights[i - 1] + gapY;
  }

  return new Map(
    items.map(item => {
      const x = startX + colOffsets[item.col] + (colWidths[item.col] - item.node.width) / 2;
      const y = startY + rowOffsets[item.row] + (rowHeights[item.row] - item.node.height) / 2;
      return [item.node.id, { x, y }];
    })
  );
};

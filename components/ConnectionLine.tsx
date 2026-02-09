import React from 'react';
import { NodeData, NodeHandleSide } from '../types';

interface ConnectionLineProps {
  source: NodeData;
  target: NodeData;
  sourceHandle?: NodeHandleSide;
  targetHandle?: NodeHandleSide;
  selected?: boolean;
  onMouseDown?: (e: React.MouseEvent<SVGPathElement>) => void;
}

type Point = { x: number; y: number };

const HANDLE_VECTORS: Record<NodeHandleSide, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 }
};

export const getHandlePosition = (node: NodeData, handle: NodeHandleSide = 'right'): Point => {
  switch (handle) {
    case 'top':
      return { x: node.x + node.width / 2, y: node.y };
    case 'bottom':
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case 'left':
      return { x: node.x, y: node.y + node.height / 2 };
    case 'right':
    default:
      return { x: node.x + node.width, y: node.y + node.height / 2 };
  }
};

export const inferFacingHandle = (sourcePoint: Point, targetPoint: Point): NodeHandleSide => {
  const dx = targetPoint.x - sourcePoint.x;
  const dy = targetPoint.y - sourcePoint.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'left' : 'right';
  }
  return dy >= 0 ? 'top' : 'bottom';
};

export const buildConnectionPath = (
  sourcePoint: Point,
  sourceHandle: NodeHandleSide,
  targetPoint: Point,
  targetHandle: NodeHandleSide
) => {
  const dx = targetPoint.x - sourcePoint.x;
  const dy = targetPoint.y - sourcePoint.y;
  const distance = Math.hypot(dx, dy);
  const curvature = Math.max(40, distance * 0.35);

  const sourceVector = HANDLE_VECTORS[sourceHandle];
  const targetVector = HANDLE_VECTORS[targetHandle];

  const c1x = sourcePoint.x + sourceVector.x * curvature;
  const c1y = sourcePoint.y + sourceVector.y * curvature;
  const c2x = targetPoint.x + targetVector.x * curvature;
  const c2y = targetPoint.y + targetVector.y * curvature;

  return `M ${sourcePoint.x} ${sourcePoint.y} C ${c1x} ${c1y} ${c2x} ${c2y} ${targetPoint.x} ${targetPoint.y}`;
};

const ConnectionLine: React.FC<ConnectionLineProps> = ({
  source,
  target,
  sourceHandle = 'right' as NodeHandleSide,
  targetHandle = 'left' as NodeHandleSide,
  selected = false,
  onMouseDown
}) => {
  const sourcePoint = getHandlePosition(source, sourceHandle);
  const targetPoint = getHandlePosition(target, targetHandle);
  const path = buildConnectionPath(sourcePoint, sourceHandle, targetPoint, targetHandle);

  return (
    <g>
      <path
        d={path}
        stroke="transparent"
        strokeWidth="14"
        fill="none"
        style={{ pointerEvents: 'stroke' }}
        className="cursor-pointer"
        onMouseDown={onMouseDown}
      />
      <path
        d={path}
        stroke={selected ? '#3b82f6' : 'var(--text-color)'}
        strokeOpacity={selected ? '0.95' : '0.3'}
        strokeWidth={selected ? '3' : '2'}
        fill="none"
        className="pointer-events-none"
      />
    </g>
  );
};

export default ConnectionLine;

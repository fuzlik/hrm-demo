export type BoardPoint = { x: number; y: number };
export type BoardView = BoardPoint & { scale: number };

export const boardSections = [
  'leads', 'fields', 'cards', 'settings', 'programs', 'exclusions', 'candidate-create', 'platform-settings', 'platform-exclusions',
] as const;
export type BoardSection = (typeof boardSections)[number];
export type BoardSectionOption = { value: BoardSection; label: string };

export type BoardNodeContent = { title: string } & (
  | { kind: 'note'; text: string }
  | { kind: 'link'; url: string }
  | { kind: 'section'; section: BoardSection; caption?: string }
);

export type BoardNode = BoardNodeContent & BoardPoint & { id: string };
export type BoardConnection = {
  id: string; from: string; to: string; label: string; directed?: boolean;
  requiresAgreement?: boolean;
  approved?: boolean;
  route?: 'horizontal' | 'vertical' | 'top' | 'top-left' | 'bottom-left';
};
export type ProjectBoardState = { nodes: BoardNode[]; connections: BoardConnection[]; diagramVersion?: number; diagramOrigin?: BoardPoint };

export const boardCard = { width: 204, height: 98 };
export const initialBoardView: BoardView = { x: 0, y: 0, scale: 1 };
export const minBoardScale = 0.125;
export const maxBoardScale = 2;

export function boardLink(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export function boardPoint(point: BoardPoint, view: BoardView): BoardPoint {
  return { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale };
}

export function zoomBoard(view: BoardView, scale: number, anchor: BoardPoint): BoardView {
  const next = Math.max(minBoardScale, Math.min(maxBoardScale, scale));
  const point = boardPoint(anchor, view);
  return { x: anchor.x - point.x * next, y: anchor.y - point.y * next, scale: next };
}

function topLeftRoute(from: BoardPoint, to: BoardPoint): BoardPoint {
  return { x: Math.min(from.x, to.x) - 78, y: Math.min(from.y, to.y) - 86 };
}

export function fitBoard({ nodes, connections, diagramOrigin }: ProjectBoardState, width: number, height: number,
  diagramBounds?: [BoardPoint, BoardPoint]): BoardView {
  if (!nodes.length) return initialBoardView;
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const { x, y } of nodes) {
    bounds.left = Math.min(bounds.left, x);
    bounds.top = Math.min(bounds.top, y);
    bounds.right = Math.max(bounds.right, x + boardCard.width);
    bounds.bottom = Math.max(bounds.bottom, y + boardCard.height);
  }
  if (diagramOrigin && diagramBounds) {
    const [start, end] = diagramBounds;
    bounds.left = Math.min(bounds.left, diagramOrigin.x + start.x);
    bounds.top = Math.min(bounds.top, diagramOrigin.y + start.y);
    bounds.right = Math.max(bounds.right, diagramOrigin.x + end.x);
    bounds.bottom = Math.max(bounds.bottom, diagramOrigin.y + end.y);
  }
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  for (const { from, to, route } of connections) {
    if (!route) continue;
    const source = nodesById.get(from);
    const target = nodesById.get(to);
    if (!source || !target) continue;
    if (route === 'top') bounds.top = Math.min(bounds.top, Math.min(source.y, target.y) - 62);
    if (route === 'top-left') {
      const corner = topLeftRoute(source, target);
      bounds.left = Math.min(bounds.left, corner.x);
      bounds.top = Math.min(bounds.top, corner.y - 20);
    }
    if (route === 'bottom-left') {
      bounds.left = Math.min(bounds.left, Math.min(source.x, target.x) - 40);
      bounds.bottom = Math.max(bounds.bottom, Math.max(source.y, target.y) + boardCard.height + 188);
    }
  }
  const padding = diagramOrigin && diagramBounds ? 42 : 52;
  const scale = Math.max(minBoardScale, Math.min(1, (width - padding) / (bounds.right - bounds.left),
    (height - padding) / (bounds.bottom - bounds.top)));
  return {
    x: (width - (bounds.left + bounds.right) * scale) / 2,
    y: (height - (bounds.top + bounds.bottom) * scale) / 2,
    scale,
  };
}

export function placeBoardNode(nodes: BoardNode[], view: BoardView, width: number, height: number): BoardPoint {
  const center = boardPoint({ x: width / 2, y: height / 2 }, view);
  const origin = { x: Math.round(center.x - boardCard.width / 2), y: Math.round(center.y - boardCard.height / 2) };
  const gap = 38;
  const stepX = boardCard.width + gap;
  const stepY = boardCard.height + gap;
  const columns = Math.max(0, Math.floor((width / view.scale - stepX) / (2 * stepX)));
  const rows = Math.max(0, Math.floor((height / view.scale - stepY) / (2 * stepY)));
  const offsets = (count: number) => [0, ...Array.from({ length: count }, (_, index) => [index + 1, -index - 1]).flat()];
  const xOffsets = offsets(columns);
  for (const row of offsets(rows)) {
    for (const column of xOffsets) {
      const point = { x: origin.x + column * stepX, y: origin.y + row * stepY };
      if (nodes.every(({ x, y }) => Math.abs(x - point.x) >= stepX || Math.abs(y - point.y) >= stepY)) return point;
    }
  }
  return { x: nodes.reduce((right, node) => Math.max(right, node.x + stepX), origin.x), y: origin.y };
}

export function connectionCurve(from: BoardPoint, to: BoardPoint, connection?: BoardConnection) {
  const draft = !connection;
  const clearance = connection?.directed ? 11 : 0;
  const sourceX = from.x + boardCard.width / 2;
  const targetX = to.x + boardCard.width / 2;

  if (connection?.route === 'top') {
    const top = Math.min(from.y, to.y) - 48;
    const endY = to.y - clearance;
    return {
      path: `M ${sourceX} ${from.y} C ${sourceX} ${top - 14} ${targetX} ${top - 14} ${targetX} ${endY}`,
      labelAt: { x: (sourceX + targetX) / 2, y: (from.y + 6 * (top - 14) + endY) / 8 },
    };
  }

  if (connection?.route === 'top-left') {
    const { x: side, y: top } = topLeftRoute(from, to);
    const targetY = to.y + boardCard.height * 0.28;
    return {
      path: `M ${sourceX} ${from.y} V ${top + 16} Q ${sourceX} ${top} ${sourceX - 16} ${top} H ${side + 16} Q ${side} ${top} ${side} ${top + 16} V ${targetY - 16} Q ${side} ${targetY} ${side + 16} ${targetY} H ${to.x - clearance}`,
      labelAt: { x: (side + sourceX) / 2, y: top },
    };
  }

  if (connection?.route === 'bottom-left') {
    const bottom = Math.max(from.y, to.y) + boardCard.height + 188;
    const side = Math.min(from.x, to.x) - 40;
    const targetY = to.y + boardCard.height / 2;
    return {
      path: `M ${sourceX} ${from.y + boardCard.height} V ${bottom - 16} Q ${sourceX} ${bottom} ${sourceX - 16} ${bottom} H ${side + 16} Q ${side} ${bottom} ${side} ${bottom - 16} V ${targetY + 16} Q ${side} ${targetY} ${side + 16} ${targetY} H ${to.x - clearance}`,
      labelAt: { x: (side + sourceX) / 2, y: bottom },
    };
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const verticalRoute = connection?.route === 'vertical';
  const horizontalRoute = connection?.route === 'horizontal';
  const horizontal = draft || horizontalRoute || (!verticalRoute && Math.abs(dx / boardCard.width) >= Math.abs(dy / boardCard.height));
  const direction = Math.sign(horizontal ? dx : dy) || 1;
  const offset = horizontal ? { x: boardCard.width * direction / 2, y: 0 }
    : { x: 0, y: boardCard.height * direction / 2 };
  const sideShift = horizontalRoute ? boardCard.height * 0.22 * (Math.sign(dy) || 1) : 0;
  const start = { x: from.x + boardCard.width / 2 + (draft ? boardCard.width / 2 : offset.x),
    y: from.y + boardCard.height / 2 + (draft ? 0 : offset.y) + sideShift };
  const end = draft ? to : {
    x: targetX - offset.x - (horizontal ? clearance * direction : 0),
    y: to.y + boardCard.height / 2 - offset.y - (horizontal ? 0 : clearance * direction) - sideShift,
  };
  const distance = horizontal ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y);
  const bend = Math.max(12, Math.min(120, (draft ? Math.hypot(dx, dy) : distance) * 0.55));
  const control = horizontal ? { x: direction * bend, y: 0 } : { x: 0, y: direction * bend };
  return {
    path: `M ${start.x} ${start.y} C ${start.x + (draft ? bend : control.x)} ${start.y + control.y} ${end.x - control.x} ${end.y - control.y} ${end.x} ${end.y}`,
    labelAt: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 + (verticalRoute ? 24 : 0) },
  };
}

export function connectionLabelAnchor(from: BoardPoint, to: BoardPoint, point: BoardPoint, label: string) {
  const halfWidth = label.length * 3.2 + 3;
  const nearby = [from, to].filter(({ x }) => x < point.x + halfWidth && x + boardCard.width > point.x - halfWidth);
  const y = point.y - 8;
  if (nearby.every((card) => y + 4 < card.y || y - 14 > card.y + boardCard.height)) return { y, guide: false };
  const above = Math.min(...nearby.map((card) => card.y)) - 9;
  const below = Math.max(...nearby.map((card) => card.y + boardCard.height)) + 19;
  return { y: Math.abs(above - y) < Math.abs(below - y) ? above : below, guide: true };
}

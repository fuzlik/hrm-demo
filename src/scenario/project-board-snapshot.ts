import { boardLink, boardSections, type BoardConnection, type BoardNode, type ProjectBoardState } from './project-board.ts';

export const boardFileDirectory = 'hrm/project-boards';
export type BoardEdit = { id: string; before: ProjectBoardState; after: ProjectBoardState };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNode(value: unknown): value is BoardNode {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string'
    || !Number.isFinite(value.x) || !Number.isFinite(value.y)) return false;
  switch (value.kind) {
    case 'note': return typeof value.text === 'string';
    case 'link': return typeof value.url === 'string' && boardLink(value.url) !== null;
    case 'section': return (value.caption === undefined || typeof value.caption === 'string')
      && boardSections.some((section) => section === value.section);
    default: return false;
  }
}

function isConnection(value: unknown, nodeIds: Set<string>): value is BoardConnection {
  return isRecord(value) && typeof value.id === 'string' && typeof value.label === 'string'
    && typeof value.from === 'string' && typeof value.to === 'string' && value.from !== value.to
    && (value.directed === undefined || typeof value.directed === 'boolean')
    && (value.requiresAgreement === undefined || typeof value.requiresAgreement === 'boolean')
    && (value.approved === undefined || typeof value.approved === 'boolean')
    && (value.route === undefined || value.route === 'horizontal' || value.route === 'vertical' || value.route === 'top'
      || value.route === 'top-left' || value.route === 'bottom-left')
    && nodeIds.has(value.from) && nodeIds.has(value.to);
}

function copyNode(node: BoardNode): BoardNode {
  const { id, title, x, y, kind } = node;
  const position = { id, title, x, y };
  switch (kind) {
    case 'note': return { ...position, kind, text: node.text };
    case 'link': return { ...position, kind, url: node.url };
    case 'section': return { ...position, kind, section: node.section, caption: node.caption };
  }
}

export function parseBoard(value: unknown): ProjectBoardState {
  if (!isRecord(value) || !Array.isArray(value.nodes) || !Array.isArray(value.connections)) {
    throw new Error('Invalid project board');
  }
  const nodes = value.nodes.filter(isNode).map(copyNode);
  const nodeIds = new Set(nodes.map(({ id }) => id));
  const connections = value.connections.filter((connection) => isConnection(connection, nodeIds));
  const connectionIds = new Set(connections.map(({ id }) => id));
  if (nodes.length !== value.nodes.length || connections.length !== value.connections.length
    || nodes.length !== nodeIds.size || connections.length !== connectionIds.size) throw new Error('Invalid project board rows');
  const origin = value.diagramOrigin;
  return {
    nodes,
    connections: connections.map(({ id, from, to, label, directed, requiresAgreement, approved, route }) => (
      { id, from, to, label, directed, requiresAgreement, approved, route }
    )),
    diagramVersion: typeof value.diagramVersion === 'number' && Number.isSafeInteger(value.diagramVersion) && value.diagramVersion > 0
      ? value.diagramVersion : value.diagramAdded === true ? 1 : undefined,
    diagramOrigin: isRecord(origin) && typeof origin.x === 'number' && typeof origin.y === 'number'
      && Number.isFinite(origin.x) && Number.isFinite(origin.y) ? { x: origin.x, y: origin.y } : undefined,
  };
}

export function parseBoardEdit(value: unknown): BoardEdit {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[\da-f-]{36}$/.test(value.id)) {
    throw new Error('Invalid project board edit');
  }
  return { id: value.id, before: parseBoard(value.before), after: parseBoard(value.after) };
}

function rowsMatch<Row extends { id: string }>(before: Row[], after: Row[]) {
  if (before === after) return true;
  if (before.length !== after.length) return false;
  return before.every((row, index) => {
    const next = after[index];
    const keys = new Set([...Object.keys(row), ...Object.keys(next)]) as Set<keyof Row>;
    return [...keys].every((key) => row[key] === next[key]);
  });
}

export function boardsMatch(before: ProjectBoardState, after: ProjectBoardState) {
  return before === after || (rowsMatch(before.nodes, after.nodes) && rowsMatch(before.connections, after.connections));
}

function mergeRows<Row extends { id: string }>(current: Row[], before: Row[], after: Row[]): Row[] {
  const original = new Map(before.map((row) => [row.id, row]));
  const edited = new Map(after.map((row) => [row.id, row]));
  const existing = new Set(current.map(({ id }) => id));
  const rows: Row[] = [];

  for (const row of current) {
    const previous = original.get(row.id);
    const next = edited.get(row.id);
    if (!previous) rows.push(row);
    else if (next) {
      const merged = { ...row };
      for (const key of new Set([...Object.keys(previous), ...Object.keys(next)]) as Set<keyof Row>) {
        if (previous[key] !== next[key]) merged[key] = next[key];
      }
      rows.push(merged);
    }
  }

  return [...rows, ...after.filter(({ id }) => !original.has(id) && !existing.has(id))];
}

export function mergeBoard(current: ProjectBoardState, before: ProjectBoardState, after: ProjectBoardState): ProjectBoardState {
  if (boardsMatch(before, after)) return current;
  const nodes = mergeRows(current.nodes, before.nodes, after.nodes);
  const ids = new Set(nodes.map(({ id }) => id));
  const connections = mergeRows(current.connections, before.connections, after.connections);
  return { ...current, nodes, connections: connections.filter(({ from, to }) => ids.has(from) && ids.has(to)) };
}

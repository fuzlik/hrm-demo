import { Text, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';
import {
  ArrowUpRight, Check, ChevronRight, Hand, Link, Link2, Maximize, Minus, MousePointer2, Network,
  PanelsTopLeft, Pencil, Plus, StickyNote, Trash2, type LucideIcon,
} from 'lucide-react';
import {
  useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type KeyboardEvent,
  type MouseEventHandler, type PointerEvent,
} from 'react';
import {
  boardCard, boardPoint, connectionCurve, connectionLabelAnchor, fitBoard, initialBoardView, maxBoardScale, minBoardScale,
  placeBoardNode, zoomBoard, type BoardConnection, type BoardNode, type BoardNodeContent,
  type BoardPoint, type BoardSection, type BoardSectionOption, type BoardView,
} from '../scenario/project-board';
import {
  diagramArrow, diagramBounds, diagramCardPosition, diagramStage, diagramStages, isPlannedDiagramCard, isPlannedDiagramConnection,
} from '../scenario/project-board-layout';
import { getBoardStore } from '../storage/project-board';
import { programHref, programsHref, settingsHref } from './hrmNavigation';
import { ProjectBoardDialog, ProjectConnectionDialog } from './ProjectBoardDialog';
import './project-board.css';

type Tool = 'select' | 'pan' | 'connect';
type Selection = { kind: 'node' | 'connection'; id: string };
type Editor = { kind: BoardNodeContent['kind']; node?: BoardNode } | { kind: 'connection'; connection: BoardConnection };
type GestureAction = { kind: 'pan'; view: BoardView } | { kind: 'move' | 'wire'; node: BoardNode };
type Gesture = GestureAction & { pointerId: number; origin: BoardPoint; moved: boolean };

const nodeIcons = { note: StickyNote, link: Link, section: PanelsTopLeft };
const keyboardOffsets: Record<string, BoardPoint> = {
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};
const saveLabels = {
  loading: 'Загружаем схему',
  saving: 'Сохраняем в проект',
  file: 'Сохранено в проекте',
  browser: 'Правки сохранены в браузере',
  retry: 'Копия сохранена в браузере',
  unsaved: 'Правки пока только на открытой доске',
};

function ToolButton({ icon: Icon, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon }) {
  return <button type="button" className="project-board-tool" {...props}><Icon size={16} aria-hidden />{children}</button>;
}

function sectionHref(programId: string, section: BoardSection) {
  if (section === 'programs') return programsHref();
  if (section === 'platform-settings' || section === 'platform-exclusions') return settingsHref();
  if (section !== 'exclusions' && section !== 'candidate-create') return programHref(programId, section);
  const url = new URL(programHref(programId, 'settings'), window.location.origin);
  url.searchParams.set('settings', section === 'exclusions' ? 'exclusions' : 'candidate');
  return `${url.pathname}${url.search}`;
}

export function ProjectBoard({ programId, label, sections, onNavigate }: {
  programId: string;
  label: string;
  sections: BoardSectionOption[];
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
}) {
  const store = getBoardStore(programId);
  const { board, status, ready } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const changeBoard = store.change;
  const [view, setView] = useState(initialBoardView);
  const [tool, setTool] = useState<Tool>('select');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [draggedNode, setDraggedNode] = useState<BoardNode | null>(null);
  const [wire, setWire] = useState<{ node: BoardNode; end: BoardPoint } | null>(null);
  const [panning, setPanning] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const didFit = useRef(false);
  const hasDiagram = board.nodes.some(({ id }) => diagramCardPosition(id));
  const nodes = draggedNode ? board.nodes.map((node) => node.id === draggedNode.id ? draggedNode : node) : board.nodes;
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const source = sourceId ? nodesById.get(sourceId) : undefined;
  const selectedNode = selection?.kind === 'node' ? nodesById.get(selection.id) : undefined;
  const selectedConnection = selection?.kind === 'connection'
    ? board.connections.find(({ id }) => id === selection.id) : undefined;

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || didFit.current) return;
    didFit.current = ready;
    setView(fitBoard(board, viewport.clientWidth, viewport.clientHeight, hasDiagram ? diagramBounds : undefined));
  }, [board, hasDiagram, ready]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let previousWidth = viewport.clientWidth;
    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = viewport;
      if (width === previousWidth) return;
      previousWidth = width;
      setView(fitBoard(board, width, height, hasDiagram ? diagramBounds : undefined));
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [board, hasDiagram]);

  useEffect(() => {
    store.sync();
    window.addEventListener('focus', store.sync);
    window.addEventListener('online', store.sync);
    window.addEventListener('storage', store.syncCache);
    return () => {
      window.removeEventListener('focus', store.sync);
      window.removeEventListener('online', store.sync);
      window.removeEventListener('storage', store.syncCache);
    };
  }, [store]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    function zoomOnWheel(event: WheelEvent) {
      event.preventDefault();
      if (gesture.current) return;
      const bounds = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
      const anchor = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
      setView((current) => zoomBoard(current, current.scale * Math.exp(-delta * 0.0015), anchor));
    }
    viewport.addEventListener('wheel', zoomOnWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', zoomOnWheel);
  }, []);

  function chooseTool(next: Tool) {
    setTool(next);
    setSourceId(null);
  }

  function size() {
    return { width: viewportRef.current?.clientWidth ?? 0, height: viewportRef.current?.clientHeight ?? 0 };
  }

  function revealNode(node: BoardNode) {
    const { width, height } = size();
    const margin = 30;
    setView((current) => {
      const left = current.x + node.x * current.scale;
      const top = current.y + node.y * current.scale;
      const right = left + boardCard.width * current.scale;
      const bottom = top + boardCard.height * current.scale;
      if (left >= margin && top >= margin && right <= width - margin && bottom <= height - margin) return current;
      return { ...current, x: (width - boardCard.width * current.scale) / 2 - node.x * current.scale,
        y: (height - boardCard.height * current.scale) / 2 - node.y * current.scale };
    });
  }

  function saveNode(content: BoardNodeContent, id?: string) {
    const { width, height } = size();
    const newId = id ?? crypto.randomUUID();
    let added: BoardNode | undefined;
    changeBoard((current) => {
      if (id) return { ...current, nodes: current.nodes.map((node) => node.id === id ? { ...node, ...content } : node) };
      added = { ...content, ...placeBoardNode(current.nodes, view, width, height), id: newId };
      return { ...current, nodes: [...current.nodes, added] };
    });
    if (added) revealNode(added);
    setEditor(null);
    chooseTool('select');
    setSelection({ kind: 'node', id: newId });
  }

  function moveNode(id: string, point: BoardPoint) {
    changeBoard((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === id ? { ...node, ...point } : node) }));
  }

  function connect(from: string, to: string) {
    if (from === to) return;
    let connection: BoardConnection | undefined;
    changeBoard((current) => {
      if (!current.nodes.some(({ id }) => id === from) || !current.nodes.some(({ id }) => id === to)) return current;
      connection = current.connections.find((item) => (item.from === from && item.to === to)
        || (!item.directed && item.to === from && item.from === to));
      if (connection) return current;
      connection = { id: crypto.randomUUID(), from, to, label: '', directed: true };
      return { ...current, connections: [...current.connections, connection] };
    });
    if (connection) setSelection({ kind: 'connection', id: connection.id });
    setSourceId(null);
  }

  function pickConnectionNode(id: string) {
    setTool('connect');
    if (source && source.id !== id) connect(source.id, id);
    else {
      setSelection(null);
      setSourceId(source?.id === id ? null : id);
    }
  }

  function pickNode(id: string) {
    if (tool === 'connect') pickConnectionNode(id);
    if (tool === 'select') setSelection({ kind: 'node', id });
  }

  function removeSelection() {
    if (!selectedNode && !selectedConnection) return;
    changeBoard((current) => ({
      ...current,
      nodes: current.nodes.filter(({ id }) => id !== selectedNode?.id),
      connections: current.connections.filter(({ id, from, to }) => (
        id !== selectedConnection?.id && from !== selectedNode?.id && to !== selectedNode?.id
      )),
    }));
    if (source?.id === selectedNode?.id) setSourceId(null);
    setSelection(null);
    viewportRef.current?.focus({ preventScroll: true });
  }

  function onBoardKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (editor) return;
    if (event.key === 'Escape') {
      chooseTool('select');
      setSelection(null);
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (!selectedNode && !selectedConnection) return;
      event.preventDefault();
      removeSelection();
    }
    const offset = keyboardOffsets[event.key];
    if (!offset) return;
    if (event.target === viewportRef.current) {
      event.preventDefault();
      setView((current) => ({ ...current, x: current.x - offset.x * 36, y: current.y - offset.y * 36 }));
    }
  }

  function startGesture(event: PointerEvent<HTMLElement>, action: GestureAction) {
    if (gesture.current) return;
    suppressClick.current = false;
    gesture.current = { ...action, pointerId: event.pointerId, origin: { x: event.clientX, y: event.clientY }, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onViewportDown(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as Element;
    const onItem = target.closest('[data-board-node], [data-board-connection], button');
    if (event.button !== 1 && (event.button !== 0 || (tool !== 'pan' && onItem))) return;
    if (target.closest('.project-board-empty button')) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    startGesture(event, { kind: 'pan', view });
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const x = event.clientX - current.origin.x;
    const y = event.clientY - current.origin.y;
    if (!current.moved && Math.hypot(x, y) < 4) return;
    current.moved = true;
    if (current.kind === 'pan') {
      setPanning(true);
      setView({ ...current.view, x: current.view.x + x, y: current.view.y + y });
    } else if (current.kind === 'move') {
      setSelection({ kind: 'node', id: current.node.id });
      setDraggedNode({ ...current.node, x: current.node.x + x / view.scale, y: current.node.y + y / view.scale });
    } else {
      const bounds = event.currentTarget.getBoundingClientRect();
      setWire({ node: current.node, end: boardPoint({ x: event.clientX - bounds.left, y: event.clientY - bounds.top }, view) });
    }
  }

  function finishGesture(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null;
    setPanning(false);
    setDraggedNode(null);
    setWire(null);
    suppressClick.current = current.moved || cancelled;
    if (cancelled) return;
    if (current.kind === 'pan' && !current.moved) {
      setSelection(null);
      setSourceId(null);
    }
    if (!current.moved) return;
    if (current.kind === 'move') moveNode(current.node.id, {
      x: Math.round(current.node.x + (event.clientX - current.origin.x) / view.scale),
      y: Math.round(current.node.y + (event.clientY - current.origin.y) / view.scale),
    });
    if (current.kind === 'wire') {
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-board-node]');
      if (target?.dataset.boardNode) connect(current.node.id, target.dataset.boardNode);
    }
  }

  function zoomBy(factor: number) {
    const { width, height } = size();
    setView((current) => zoomBoard(current, current.scale * factor, { x: width / 2, y: height / 2 }));
  }

  function editNode(node: BoardNode) {
    setEditor({ kind: node.kind, node });
  }

  const hint = wire ? 'Отпустите на карточке, чтобы провести связь'
    : tool === 'connect' ? (source ? 'Выберите вторую карточку' : 'Выберите первую карточку')
      : tool === 'pan' ? 'Перетаскивайте поле, чтобы перемещаться по схеме'
        : 'Перетаскивайте карточки. Чтобы связать две карточки, потяните за круглую точку.';

  return (
    <section className="project-board" aria-label={label} onKeyDown={onBoardKeyDown}>
      <header className="project-board-heading">
        <Text as="h1" variant={TextVariant.H2} weight={TextWeight.Semibold}>{label}</Text>
        <div className="project-board-save" data-status={status}>
          <span role="status">
            {(status === 'file' || status === 'browser') && <Check size={15} aria-hidden />}
            {saveLabels[status]}
          </span>
          {import.meta.env.DEV && (status === 'retry' || status === 'unsaved') && (
            <button type="button" className="project-board-retry" onClick={store.sync}>Повторить запись в проект</button>
          )}
        </div>
      </header>

      <div className="project-board-frame">
        <div className="project-board-toolbar" role="group" aria-label="Инструменты доски">
          <div className="project-board-tools" role="group" aria-label="Режим работы">
            <ToolButton icon={MousePointer2} aria-label="Выбор" title="Выбор" aria-pressed={tool === 'select'} onClick={() => chooseTool('select')} />
            <ToolButton icon={Hand} aria-label="Перемещение по доске" title="Перемещение по доске" aria-pressed={tool === 'pan'} onClick={() => chooseTool('pan')} />
            <ToolButton icon={Link2} aria-pressed={tool === 'connect'} disabled={nodes.length < 2}
              onClick={() => chooseTool(tool === 'connect' ? 'select' : 'connect')}>Связать</ToolButton>
          </div>
          <div className="project-board-tools" role="group" aria-label="Добавить на доску">
            <ToolButton icon={StickyNote} onClick={() => setEditor({ kind: 'note' })}>Заметка</ToolButton>
            <ToolButton icon={Link} onClick={() => setEditor({ kind: 'link' })}>Ссылка</ToolButton>
            <ToolButton icon={PanelsTopLeft} onClick={() => setEditor({ kind: 'section' })}>Раздел HRM</ToolButton>
          </div>
          {(selectedNode || selectedConnection) && (
            <div className="project-board-tools project-board-selection" role="group" aria-label="Выбранный объект">
              {selectedNode && <ToolButton icon={Pencil} onClick={() => editNode(selectedNode)}>Редактировать</ToolButton>}
              {selectedConnection && <ToolButton icon={Pencil} onClick={() => setEditor({ kind: 'connection', connection: selectedConnection })}>Подписать связь</ToolButton>}
              <ToolButton icon={Trash2} aria-label={selectedNode ? 'Удалить карточку' : 'Удалить связь'} title="Удалить" onClick={removeSelection} />
            </div>
          )}
        </div>

        <div className="project-board-viewport" ref={viewportRef} role="region" aria-label="Поле связей" tabIndex={0}
          data-tool={tool} data-panning={panning}
          style={{ backgroundSize: `${24 * view.scale}px ${24 * view.scale}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
          onPointerDown={onViewportDown} onPointerMove={onPointerMove} onPointerUp={finishGesture}
          onPointerCancel={(event) => finishGesture(event, true)} onLostPointerCapture={(event) => finishGesture(event, true)}>
          {nodes.length === 0 && (
            <div className="project-board-empty">
              <span className="project-board-empty-icon"><Network size={28} aria-hidden /></span>
              <h2>Начните схему проекта</h2>
              <p>Добавьте заметку, ссылку или раздел HRM. Соедините карточки, чтобы показать, как они связаны.</p>
              <ToolButton icon={Plus} onClick={() => setEditor({ kind: 'note' })}>Добавить заметку</ToolButton>
            </div>
          )}
          <svg className="project-board-edges" aria-label="Связи между карточками">
            <defs>
              {['project-board-arrow', 'project-board-agreement-arrow', 'project-board-approved-arrow'].map((id) => (
                <marker key={id} id={id} markerWidth="10" markerHeight="10" viewBox="0 0 10 10" refX="9" refY="5"
                  orient="auto" markerUnits="userSpaceOnUse">
                  <path d="M 1 1 L 9 5 L 1 9 Z" className={id} />
                </marker>
              ))}
            </defs>
            <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
              {board.diagramOrigin && (
                <g transform={`translate(${board.diagramOrigin.x} ${board.diagramOrigin.y})`} aria-hidden="true">
                  {diagramStages.filter(({ cards }) => cards.some(({ id }) => nodesById.has(id))).map(({ title, tone, x }) => (
                    <g key={title} className="project-board-stage" data-tone={tone}>
                      <rect x={x - 9} y={diagramStage.y} width={boardCard.width + 18} height={diagramStage.height} rx={13} />
                      <text x={x + 5} y={-25}>{title}</text>
                    </g>
                  ))}
                </g>
              )}
              {board.connections.map((connection) => {
                const from = nodesById.get(connection.from);
                const to = nodesById.get(connection.to);
                if (!from || !to) return null;
                const arranged = diagramArrow(from, to, connection, board.diagramOrigin);
                const curve = connectionCurve(from, to, connection);
                const path = arranged?.path ?? curve.path;
                const labelAt = arranged?.label ?? curve.labelAt;
                const labelPosition = connection.label && (arranged?.label ? { y: labelAt.y, guide: false }
                  : connectionLabelAnchor(from, to, labelAt, connection.label));
                const selected = selectedConnection?.id === connection.id;
                const planned = isPlannedDiagramConnection(connection);
                const approved = connection.approved === true;
                const requiresAgreement = !approved && connection.requiresAgreement === true;
                const marker = approved ? 'project-board-approved-arrow'
                  : requiresAgreement ? 'project-board-agreement-arrow' : 'project-board-arrow';
                const description = approved ? 'Согласовано' : requiresAgreement ? 'На согласование' : planned ? 'Проектная связь' : undefined;
                const muted = selectedNode ? selectedNode.id !== connection.from && selectedNode.id !== connection.to
                  : Boolean(selectedConnection && !selected);
                const select = () => { if (tool !== 'pan') setSelection({ kind: 'connection', id: connection.id }); };
                return (
                  <g className="project-board-edge" key={connection.id} data-board-connection={connection.id}
                    data-planned={planned} data-agreement={requiresAgreement} data-approved={approved} data-muted={muted}
                    role="button" tabIndex={tool === 'pan' ? -1 : 0} aria-pressed={selected}
                    aria-label={`Связь: ${from.title} ${connection.directed ? '→' : '—'} ${to.title}${connection.label ? `, ${connection.label}` : ''}`}
                    aria-description={description}
                    onClick={select} onDoubleClick={() => setEditor({ kind: 'connection', connection })}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); }
                    }}>
                    <path className="project-board-edge-hit" d={path} />
                    <path className="project-board-edge-line" d={path} markerEnd={connection.directed ? `url(#${marker})` : undefined} />
                    {labelPosition && <>
                      {arranged?.guideY !== undefined && <line className="project-board-label-guide" x1={labelAt.x}
                        y1={arranged.guideY} x2={labelAt.x} y2={labelPosition.y + 4} />}
                      {labelPosition.guide && <line className="project-board-label-guide" x1={labelAt.x} y1={labelAt.y} x2={labelAt.x} y2={labelPosition.y - 3} />}
                      <text x={labelAt.x} y={labelPosition.y}>{connection.label}</text>
                    </>}
                  </g>
                );
              })}
              {wire && <path className="project-board-edge-draft" d={connectionCurve(wire.node, wire.end).path} />}
            </g>
          </svg>

          <div className="project-board-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
            {nodes.map((node) => {
              const Icon = nodeIcons[node.kind];
              const section = node.kind === 'section' ? sections.find(({ value }) => value === node.section) : undefined;
              return (
                <article key={node.id} className="project-board-node" data-board-node={node.id} data-kind={node.kind}
                  data-selected={selectedNode?.id === node.id} data-source={(wire?.node.id ?? source?.id) === node.id}
                  data-dragged={draggedNode?.id === node.id} data-planned={isPlannedDiagramCard(node.id)}
                  style={{ left: node.x, top: node.y, width: boardCard.width, height: boardCard.height }}>
                  <button type="button" className="project-board-card" title={node.title} aria-label={node.title}
                    aria-description={isPlannedDiagramCard(node.id) ? 'Проектный раздел' : undefined}
                    aria-pressed={selectedNode?.id === node.id || source?.id === node.id} tabIndex={tool === 'pan' ? -1 : 0}
                    onPointerDown={(event) => { if (event.button === 0 && tool === 'select') startGesture(event, { kind: 'move', node }); }}
                    onClick={(event) => {
                      if (!suppressClick.current || event.detail === 0 || tool === 'connect') pickNode(node.id);
                      suppressClick.current = false;
                    }}
                    onDoubleClick={() => { if (tool === 'select') editNode(node); }}
                    onKeyDown={(event) => {
                      const offset = keyboardOffsets[event.key];
                      if (tool !== 'select' || !offset) return;
                      event.preventDefault();
                      setSelection({ kind: 'node', id: node.id });
                      moveNode(node.id, { x: node.x + offset.x * 16, y: node.y + offset.y * 16 });
                    }}>
                    <span className="project-board-card-icon"><Icon size={15} aria-hidden /></span>
                    <strong>{node.title}</strong>
                    {node.kind === 'note' && node.text && <span className="project-board-card-detail">{node.text}</span>}
                    {node.kind === 'section' && !section && node.caption && <span className="project-board-card-detail">{node.caption}</span>}
                  </button>
                  {node.kind === 'link' && (
                    <a className="project-board-card-link" href={node.url} target="_blank" rel="noopener noreferrer" title={node.url}
                      tabIndex={tool === 'select' ? undefined : -1} aria-label={`Открыть ссылку «${node.title}»`}>
                      <span>{new URL(node.url).hostname}</span><ArrowUpRight size={14} aria-hidden />
                    </a>
                  )}
                  {node.kind === 'section' && section && (
                    <a className="project-board-card-link" href={sectionHref(programId, section.value)} onClick={onNavigate}
                      tabIndex={tool === 'select' ? undefined : -1} aria-label={`Перейти в раздел «${section.label}»`}>
                      <span>{node.caption ?? 'Перейти в раздел'}</span><ChevronRight size={14} aria-hidden />
                    </a>
                  )}
                  <button type="button" className="project-board-port" tabIndex={tool === 'pan' ? -1 : 0}
                    aria-label={`Связать карточку «${node.title}»`} title="Провести связь" disabled={nodes.length < 2}
                    onPointerDown={(event) => { if (event.button === 0 && tool !== 'pan') startGesture(event, { kind: 'wire', node }); }}
                    onClick={(event) => {
                      if (!suppressClick.current || event.detail === 0) pickConnectionNode(node.id);
                      suppressClick.current = false;
                    }} />
                </article>
              );
            })}
          </div>
        </div>

        <footer className="project-board-footer">
          {hasDiagram && tool === 'select' && !wire ? (
            <div className="project-board-legend" aria-label="Обозначения связей">
              <span>Работает в демо</span>
              <span data-line="planned">Проектная связь</span>
              {board.connections.some(({ approved }) => approved) && <span data-line="approved">Согласовано</span>}
              {board.connections.some(({ requiresAgreement }) => requiresAgreement) && <span data-line="agreement">На согласование</span>}
            </div>
          ) : <span className="project-board-hint" role="status">{nodes.length ? hint : 'Колесо мыши меняет масштаб'}</span>}
          <div className="project-board-zoom" role="group" aria-label="Масштаб">
            <ToolButton icon={Minus} aria-label="Уменьшить масштаб" title="Уменьшить масштаб" disabled={view.scale <= minBoardScale}
              onClick={() => zoomBy(1 / 1.2)} />
            <span>{Math.round(view.scale * 100)}%</span>
            <ToolButton icon={Plus} aria-label="Увеличить масштаб" title="Увеличить масштаб" disabled={view.scale >= maxBoardScale} onClick={() => zoomBy(1.2)} />
            <ToolButton icon={Maximize} aria-label="Вписать схему" title="Вписать схему" onClick={() => {
              const { width, height } = size();
              setView(fitBoard(board, width, height, hasDiagram ? diagramBounds : undefined));
            }} />
          </div>
        </footer>
      </div>

      {editor?.kind === 'connection' && <ProjectConnectionDialog label={editor.connection.label} onClose={() => setEditor(null)}
        onSave={(value) => {
          changeBoard((current) => ({ ...current, connections: current.connections.map((connection) => (
            connection.id === editor.connection.id ? { ...connection, label: value } : connection
          )) }));
          setEditor(null);
        }} />}
      {editor && editor.kind !== 'connection' && <ProjectBoardDialog kind={editor.kind} node={editor.node} sections={sections}
        onClose={() => setEditor(null)} onSave={(content) => saveNode(content, editor.node?.id)} />}
    </section>
  );
}

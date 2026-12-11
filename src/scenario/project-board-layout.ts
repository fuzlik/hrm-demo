import { boardCard, type BoardConnection, type BoardNode, type BoardPoint } from './project-board.ts';

const prefix = 'hrm-diagram:';
const plannedCards = new Set(['platform-fields', 'surveys', 'funnel', 'transfer', 'hrp-simulations'].map((key) => prefix + key));
const column = [0, 256, 512, 768, 1024];
const row = [0, 138, 276, 414];

const baseStages = ([
  { title: 'Платформа HRM', tone: 'platform', cards: [
    ['platform-access', 0], ['platform-settings', 1], ['platform-fields', 2], ['platform-exclusions', 3],
  ] },
  { title: 'Настройка программы', tone: 'program', cards: [
    ['programs', 0], ['fields', 2], ['exclusions', 3],
  ] },
  { title: 'Формы и шаблоны', tone: 'program', cards: [
    ['hrp-simulations', 0], ['surveys', 1], ['template', 2], ['lead-form', 3],
  ] },
  { title: 'Работа с кандидатами', tone: 'candidates', cards: [
    ['candidate', 2], ['leads', 3],
  ] },
  { title: 'Отбор и действия', tone: 'candidates', cards: [
    ['transfer', 0], ['funnel', 1],
  ] },
] as const).map(({ title, tone, cards }, index) => ({
  title, tone, x: column[index], cards: cards.map(([key, index]) => ({ id: prefix + key, y: row[index] })),
}));

const baseCardPositions = new Map(baseStages.flatMap(({ x, cards }) => cards.map(({ id, y }) => [id, { x, y }])));

function expandGaps(value: number, starts: number[], cardSize: number, gapIncrease: number) {
  let expanded = value;
  for (let index = 1; index < starts.length; index++) {
    const gapStart = starts[index - 1] + cardSize;
    const gapEnd = starts[index];
    const fraction = Math.max(0, Math.min(1, (value - gapStart) / (gapEnd - gapStart)));
    expanded += fraction * gapIncrease;
  }
  return expanded;
}

export function spaceDiagramPoint({ x, y }: BoardPoint): BoardPoint {
  return { x: expandGaps(x, column, boardCard.width, 36), y: expandGaps(y, row, boardCard.height, 26) };
}

export const diagramStages = baseStages.map((stage) => ({ ...stage, x: spaceDiagramPoint({ x: stage.x, y: 0 }).x }));
const top = -104;
const bottom = row[3] + boardCard.height + 106;
const left = -36;
const right = column[4] + boardCard.width + 60;
export const diagramBounds: [BoardPoint, BoardPoint] = [spaceDiagramPoint({ x: left, y: top }), spaceDiagramPoint({ x: right, y: bottom })];
export const diagramStage = { y: -50, height: spaceDiagramPoint({ x: 0, y: row[3] + boardCard.height + 14 }).y + 50 };

export function baseDiagramCardPosition(id: string) {
  return baseCardPositions.get(id);
}

export function diagramCardPosition(id: string) {
  const position = baseDiagramCardPosition(id);
  return position && spaceDiagramPoint(position);
}

export function isPlannedDiagramCard(id: string) {
  return plannedCards.has(id);
}

export function isPlannedDiagramConnection({ id, from, to }: BoardConnection) {
  return id === `${from}/${to}` && (plannedCards.has(from) || plannedCards.has(to));
}

type Point = [number, number];
type ArrowLayout = { points: Point[]; label?: Point };
type Side = 'left' | 'right' | 'top' | 'bottom';

function port(key: string, side: Side, offset: number, end = false): Point {
  const { x, y } = baseCardPositions.get(prefix + key)!;
  const gap = end ? 8 : 0;
  if (side === 'left') return [x - gap, y + offset];
  if (side === 'right') return [x + boardCard.width + gap, y + offset];
  if (side === 'top') return [x + offset, y - gap];
  return [x + offset, y + boardCard.height + gap];
}

const routes: Record<string, ArrowLayout> = {
  'platform-access/programs': {
    points: [port('platform-access', 'right', 25), port('programs', 'left', 25, true)], label: [230, -7],
  },
  'platform-settings/platform-fields': {
    points: [port('platform-settings', 'bottom', 102), port('platform-fields', 'top', 102, true)],
  },
  'platform-settings/platform-exclusions': {
    points: [port('platform-settings', 'left', 48), [-23, 186], [-23, 478], port('platform-exclusions', 'left', 64, true)],
  },
  'platform-fields/fields': {
    points: [port('platform-fields', 'right', 12), port('fields', 'left', 12, true)], label: [230, 268],
  },
  'platform-exclusions/exclusions': {
    points: [port('platform-exclusions', 'right', 12), port('exclusions', 'left', 12, true)], label: [230, 406],
  },
  'programs/fields': {
    points: [port('programs', 'bottom', 102), port('fields', 'top', 102, true)],
  },
  'fields/surveys': {
    points: [port('fields', 'right', 10), [475, 286], [475, 183], port('surveys', 'left', 45, true)], label: [463, 222],
  },
  'fields/template': {
    points: [port('fields', 'right', 26), port('template', 'left', 26, true)], label: [486, 267],
  },
  'fields/lead-form': {
    points: [port('fields', 'right', 77), [484, 353], [484, 446], port('lead-form', 'left', 32, true)], label: [482, 400],
  },
  'surveys/template': {
    points: [port('surveys', 'bottom', 102), port('template', 'top', 102, true)], label: [622, 258],
  },
  'surveys/candidate': {
    points: [port('surveys', 'right', 58), [731, 196], [731, 299], port('candidate', 'left', 23, true)], label: [772, 219],
  },
  'hrp-simulations/template': {
    points: [port('hrp-simulations', 'right', 66), [744, 66], [744, 286], port('template', 'right', 10, true)], label: [750, 254],
  },
  'hrp-simulations/candidate': {
    points: [port('hrp-simulations', 'right', 30), [810, 30], port('candidate', 'top', 42, true)], label: [790, 164],
  },
  'candidate/hrp-simulations': {
    points: [port('candidate', 'top', 70), [838, 15], port('hrp-simulations', 'right', 15)], label: [795, 5],
  },
  'template/candidate': {
    points: [port('template', 'right', 43), port('candidate', 'left', 43, true)],
  },
  'template/leads': {
    points: [port('template', 'bottom', 134), [646, 394], [816, 394], port('leads', 'top', 48, true)], label: [735, 386],
  },
  'template/lead-form': {
    points: [port('template', 'bottom', 55), port('lead-form', 'top', 55, true)], label: [606, 397],
  },
  'candidate/leads': {
    points: [port('candidate', 'bottom', 102), port('leads', 'top', 102, true)], label: [840, 387],
  },
  'leads/candidate': {
    points: [port('leads', 'top', 170), port('candidate', 'bottom', 170, true)], label: [951, 400],
  },
  'exclusions/leads': {
    points: [port('exclusions', 'bottom', 153), [409, 539], [907, 539], port('leads', 'bottom', 139, true)], label: [654, 532],
  },
  'lead-form/leads': {
    points: [port('lead-form', 'right', 18), port('leads', 'left', 18, true)], label: [742, 406],
  },
  'candidate/funnel': {
    points: [port('candidate', 'right', 31), [998, 307], [998, 184], port('funnel', 'left', 46)], label: [998, 259],
  },
  'candidate/transfer': {
    points: [port('candidate', 'top', 102), [870, 48], port('transfer', 'left', 48, true)], label: [950, 35],
  },
  'transfer/programs': {
    points: [port('transfer', 'right', 37), [1262, 37], [1262, -74], [454, -74], port('programs', 'top', 198, true)],
    label: [850, -82],
  },
  'funnel/exclusions': {
    points: [port('funnel', 'right', 62), [1262, 200], [1262, 568], [320, 568], port('exclusions', 'bottom', 64, true)],
    label: [791, 561],
  },
  'funnel/leads': {
    points: [port('funnel', 'right', 62), [1262, 200], [1262, 568], [951, 568], port('leads', 'bottom', 183)],
    label: [1102, 561],
  },
  'funnel/fields': {
    points: [port('funnel', 'right', 32), [1282, 170], [1282, 595], [228, 595], [228, 350], port('fields', 'left', 74, true)],
    label: [690, 587],
  },
};

function roundedPath(points: Point[]) {
  let path = `M ${points[0].join(' ')}`;
  for (let index = 1; index < points.length - 1; index++) {
    const [x, y] = points[index];
    const [previousX, previousY] = points[index - 1];
    const [nextX, nextY] = points[index + 1];
    const radius = Math.min(9, Math.hypot(previousX - x, previousY - y) / 2, Math.hypot(nextX - x, nextY - y) / 2);
    path += ` L ${x + Math.sign(previousX - x) * radius} ${y + Math.sign(previousY - y) * radius}`;
    path += ` Q ${x} ${y} ${x + Math.sign(nextX - x) * radius} ${y + Math.sign(nextY - y) * radius}`;
  }
  return `${path} L ${points.at(-1)!.join(' ')}`;
}

export function diagramArrow(from: BoardNode, to: BoardNode, connection: BoardConnection, origin?: BoardPoint) {
  if (!origin || (!connection.directed && !connection.requiresAgreement) || connection.id !== `${from.id}/${to.id}`) return;
  const route = routes[`${from.id.slice(prefix.length)}/${to.id.slice(prefix.length)}`];
  if (!route) return;
  if ([from, to].some((node) => {
    const position = diagramCardPosition(node.id);
    return !position || node.x !== position.x + origin.x || node.y !== position.y + origin.y;
  })) return;

  const placePoint = ([x, y]: Point): Point => {
    const spaced = spaceDiagramPoint({ x, y });
    return [spaced.x + origin.x, spaced.y + origin.y];
  };
  const points = route.points.map(placePoint);
  const path = roundedPath(points);
  const labelPosition = route.label && placePoint(route.label);
  const label = labelPosition && { x: labelPosition[0], y: labelPosition[1] };
  const [start, end] = points;
  const guideY = label && points.length === 2 && start[1] === end[1] && start[1] - label.y > 18 ? start[1] : undefined;
  return { path, label, guideY };
}

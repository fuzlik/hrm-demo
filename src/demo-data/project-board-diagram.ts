import { boardCard, type BoardConnection, type BoardNode, type BoardNodeContent, type ProjectBoardState } from '../scenario/project-board.ts';
import { baseDiagramCardPosition, diagramCardPosition, spaceDiagramPoint } from '../scenario/project-board-layout.ts';

function card(key: string, x: number, y: number, content: BoardNodeContent): BoardNode {
  return { ...content, id: `hrm-diagram:${key}`, x, y };
}

const programs = card('programs', 0, 0, { kind: 'section', section: 'programs', title: 'Программы', caption: 'Список программ' });
const fields = card('fields', 302, 0, { kind: 'section', section: 'fields', title: 'Библиотека полей', caption: 'Поля программы' });
const surveys = card('surveys', 604, 0, { kind: 'note', title: 'Анкеты', text: 'Вопросы и ответы кандидатов' });
const transfer = card('transfer', 906, 0, { kind: 'note', title: 'Перенос между программами', text: 'Кандидат → целевая программа' });

const template = card('template', 302, 182, { kind: 'section', section: 'cards', title: 'Шаблон карточки кандидата', caption: 'Конструктор шаблона' });
const candidate = card('candidate', 604, 182, { kind: 'note', title: 'Карточка кандидата', text: 'Данные и документы кандидата' });
const funnel = card('funnel', 906, 182, { kind: 'note', title: 'Воронка 1С: ТУ', text: 'Этапы отбора и статусы' });

const exclusions = card('exclusions', 0, 300, { kind: 'section', section: 'exclusions', title: 'Причины исключений', caption: 'Справочник программы' });
const leadForm = card('lead-form', 0, 445, { kind: 'section', section: 'candidate-create', title: 'Поля для создания кандидата', caption: 'Настройка формы' });
const leads = card('leads', 302, 364, { kind: 'section', section: 'leads', title: 'Лиды', caption: 'Списки кандидатов' });
const hrp = card('hrp-simulations', 512, 0, {
  kind: 'note', title: 'HRP для симуляций', text: 'Каталог и прогресс симуляций',
});

const diagramNodes = [programs, fields, surveys, transfer, template, candidate, funnel, exclusions, leadForm, leads];

function arrow(from: BoardNode, to: BoardNode, label = '', route?: BoardConnection['route']): BoardConnection {
  return { id: `${from.id}/${to.id}`, from: from.id, to: to.id, label, directed: true, route };
}

const diagramConnections = [
  arrow(programs, fields),
  arrow(fields, surveys, 'Поля анкеты'),
  arrow(fields, template, 'Поля карточки'),
  arrow(surveys, template, 'Ответы'),
  arrow(template, candidate),
  arrow(template, leads),
  arrow(candidate, leads, 'Данные'),
  arrow(exclusions, leads),
  arrow(leadForm, leads, 'Создание'),
  arrow(candidate, funnel, 'Статус'),
  arrow(candidate, transfer),
  arrow(transfer, programs, 'Целевая программа', 'top'),
  arrow(funnel, exclusions, 'Исключение из воронки', 'bottom-left'),
];

function addProgramDiagram(board: ProjectBoardState): ProjectBoardState {
  const offset = board.nodes.reduce((right, node) => Math.max(right, node.x + boardCard.width + 124), 0);
  return {
    diagramVersion: 1,
    nodes: [...diagramNodes.map((node) => ({ ...node, x: node.x + offset })), ...board.nodes],
    connections: [...diagramConnections, ...board.connections],
  };
}

function addPlatformDiagram(board: ProjectBoardState): ProjectBoardState {
  const programRoot = board.nodes.find(({ id }) => id === programs.id);
  const fieldLibrary = board.nodes.find(({ id }) => id === fields.id);
  const x = programRoot?.x ?? (fieldLibrary ? fieldLibrary.x - fields.x : board.nodes[0]?.x ?? 0);
  const y = board.nodes.reduce((top, node) => Math.min(top, node.y), programRoot?.y ?? 0) - 181;
  const access = card('platform-access', x, y, { kind: 'note', title: 'Доступ', text: 'Роли и права доступа к программам' });
  const settings = card('platform-settings', x + 302, y, {
    kind: 'section', section: 'platform-settings', title: 'Настройки HRM', caption: 'Общие параметры',
  });
  const reasons = card('platform-exclusions', x + 604, y, {
    kind: 'section', section: 'platform-exclusions', title: 'Настройка причин исключений', caption: 'Общий справочник',
  });
  const fieldSettings = card('platform-fields', x + 906, y, {
    kind: 'note', title: 'Настройка полей', text: 'Состав полей уточняется',
  });
  const connections = [arrow(settings, reasons), arrow(settings, fieldSettings, '', 'top')];
  if (programRoot) connections.push(arrow(access, programRoot, 'Права на программы'));
  return { diagramVersion: 2, nodes: [access, settings, reasons, fieldSettings, ...board.nodes],
    connections: [...connections, ...board.connections] };
}

type DiagramLink = Pick<BoardConnection, 'from' | 'to' | 'label' | 'route' | 'directed' | 'requiresAgreement'>;

function addDiagramConnection(board: ProjectBoardState, diagramVersion: number, {
  from, to, label, route, directed = true, requiresAgreement,
}: DiagramLink): ProjectBoardState {
  const source = board.nodes.find(({ id }) => id === from);
  const destination = board.nodes.find(({ id }) => id === to);
  if (!source || !destination) return { ...board, diagramVersion };
  const existing = board.connections.find((edge) => edge.id === `${from}/${to}`
    || (Boolean(edge.directed) === directed && edge.from === from && edge.to === to));
  if (existing) {
    const connections = requiresAgreement && !existing.requiresAgreement ? board.connections.map((edge) => (
      edge.id === existing.id ? { ...edge, requiresAgreement: true } : edge
    )) : board.connections;
    return { ...board, diagramVersion, connections };
  }
  const connection = { ...arrow(source, destination, label, route), directed, requiresAgreement };
  return { ...board, diagramVersion, connections: [connection, ...board.connections] };
}

function arrangeDiagram(board: ProjectBoardState): ProjectBoardState {
  const x = board.nodes.reduce((right, node) => baseDiagramCardPosition(node.id) ? right : Math.max(right, node.x + boardCard.width + 124), 0);
  return {
    diagramVersion: 6,
    diagramOrigin: { x, y: 0 },
    nodes: board.nodes.map((node) => {
      const position = baseDiagramCardPosition(node.id);
      return position ? { ...node, x: position.x + x, y: position.y } : node;
    }),
    connections: board.connections.map((connection) => (
      connection.id === `${connection.from}/${connection.to}` && baseDiagramCardPosition(connection.from) && baseDiagramCardPosition(connection.to)
        ? { ...connection, route: undefined } : connection
    )),
  };
}

function clarifyProgramFlows(board: ProjectBoardState): ProjectBoardState {
  const withFormSource = addDiagramConnection(board, 7, {
    from: template.id, to: leadForm.id, label: 'Из шаблона',
  });
  const withCardOpening = addDiagramConnection(withFormSource, 7, {
    from: leads.id, to: candidate.id, label: 'Открыть',
  });
  return {
    ...withCardOpening,
    connections: withCardOpening.connections.map((connection) => (
      connection.id === `${fields.id}/${leadForm.id}` && connection.label === 'Поля формы'
        ? { ...connection, label: 'Типы и названия' } : connection
    )),
  };
}

function addDiagramSpacing(board: ProjectBoardState): ProjectBoardState {
  const origin = board.diagramOrigin;
  return {
    ...board,
    diagramVersion: 8,
    nodes: origin ? board.nodes.map((node) => {
      const { x, y } = spaceDiagramPoint({ x: node.x - origin.x, y: node.y - origin.y });
      return { ...node, x: x + origin.x, y: y + origin.y };
    }) : board.nodes,
  };
}

function clarifyCandidateReview(board: ProjectBoardState): ProjectBoardState {
  const defaultLabels = new Map([
    [`${template.id}/${leads.id}`, 'Колонки списка'],
    [`${exclusions.id}/${leads.id}`, 'Причина исключения'],
  ]);
  return {
    ...board,
    diagramVersion: 9,
    nodes: board.nodes.map((node) => (
      node.id === candidate.id && node.kind === 'note' && candidate.kind === 'note' && node.text === candidate.text
        ? { ...node, text: 'Кандидат заполняет, HR проверяет' } : node
    )),
    connections: board.connections.map((connection) => {
      const label = defaultLabels.get(connection.id);
      return label && !connection.label ? { ...connection, label } : connection;
    }),
  };
}

function addHrpSimulationLinks(board: ProjectBoardState): ProjectBoardState {
  const position = diagramCardPosition(hrp.id) ?? hrp;
  const x = position.x + (board.diagramOrigin?.x ?? 0);
  const y = position.y + (board.diagramOrigin?.y ?? 0);
  const occupied = board.nodes.some((node) => Math.abs(node.x - x) < boardCard.width && Math.abs(node.y - y) < boardCard.height);
  const top = occupied ? board.nodes.reduce((min, node) => Math.min(min, node.y), y) - boardCard.height - 44 : y;
  const withHrp = board.nodes.some(({ id }) => id === hrp.id) ? board : {
    ...board, nodes: [...board.nodes, { ...hrp, x, y: top }],
  };
  const withCatalog = addDiagramConnection(withHrp, 10, {
    from: hrp.id, to: template.id, label: 'Каталог симуляций',
  });
  return addDiagramConnection(withCatalog, 10, {
    from: hrp.id, to: candidate.id, label: 'Прогресс симуляций',
  });
}

function markLinksForAgreement(board: ProjectBoardState): ProjectBoardState {
  const hasLeads = board.nodes.some(({ id }) => id === leads.id);
  const connections = board.connections
    .filter(({ id, label }) => !(hasLeads && id === `${funnel.id}/${exclusions.id}` && label === 'Исключение из воронки'))
    .map((connection) => {
      if (connection.id === `${candidate.id}/${funnel.id}` && connection.label === 'Статус') {
        return { ...connection, label: 'Обмен статусами', directed: false };
      }
      if (connection.id === `${surveys.id}/${template.id}` && connection.label === 'Ответы') {
        return { ...connection, label: 'Сопоставление полей' };
      }
      return connection;
    });

  const reviewLinks: DiagramLink[] = [
    { from: candidate.id, to: hrp.id, label: 'Назначение симуляций', directed: false },
    { from: surveys.id, to: candidate.id, label: 'Ответы анкеты' },
    { from: candidate.id, to: funnel.id, label: 'Обмен статусами', directed: false },
    { from: funnel.id, to: leads.id, label: 'Обмен исключениями', directed: false },
  ];
  return reviewLinks.reduce<ProjectBoardState>((updated, link) => addDiagramConnection(updated, 11, {
    ...link, requiresAgreement: true,
  }), { ...board, diagramVersion: 11, connections });
}

function markTransferForAgreement(board: ProjectBoardState): ProjectBoardState {
  return {
    ...board,
    diagramVersion: 14,
    nodes: board.nodes.map((node) => (
      node.id === transfer.id && node.kind === 'note' && transfer.kind === 'note' && node.text === transfer.text
        ? { ...node, text: 'Какие данные переходят с кандидатом?' } : node
    )),
    connections: board.connections.map((connection) => {
      if (connection.from === candidate.id && connection.to === transfer.id) {
        return { ...connection, label: connection.label || 'Состав данных при переносе', requiresAgreement: true };
      }
      if (connection.from === transfer.id && connection.to === programs.id) {
        return { ...connection, requiresAgreement: true };
      }
      return connection;
    }),
  };
}

export function withProjectDiagram(board: ProjectBoardState): ProjectBoardState {
  const version = board.diagramVersion ?? 0;
  if (version >= 15) return board;
  const withProgram = version === 0 ? addProgramDiagram(board) : board;
  const withPlatform = version < 2 ? addPlatformDiagram(withProgram) : withProgram;
  const withExclusionLink = version < 3 ? addDiagramConnection(withPlatform, 3, {
    from: 'hrm-diagram:platform-exclusions', to: exclusions.id, label: 'Выбор из общего справочника', route: 'top-left',
  }) : withPlatform;
  const withFieldSettings = version < 4 ? addDiagramConnection(withExclusionLink, 4, {
    from: 'hrm-diagram:platform-fields', to: fields.id, label: 'Общие настройки полей', route: 'vertical',
  }) : withExclusionLink;
  const withFormLink = version < 5 ? addDiagramConnection(withFieldSettings, 5, {
    from: fields.id, to: leadForm.id, label: 'Поля формы', route: 'horizontal',
  }) : withFieldSettings;
  const arranged = version < 6 ? arrangeDiagram(withFormLink) : withFormLink;
  const withProgramFlows = version < 7 ? clarifyProgramFlows(arranged) : arranged;
  const spaced = version < 8 ? addDiagramSpacing(withProgramFlows) : withProgramFlows;
  const withReview = version < 9 ? clarifyCandidateReview(spaced) : spaced;
  const withHrp = version < 10 ? addHrpSimulationLinks(withReview) : withReview;
  const withAgreement = version < 11 ? markLinksForAgreement(withHrp) : withHrp;
  const removedCardId = 'hrm-diagram:tags';
  const withoutTags = version < 12 ? {
    ...withAgreement,
    diagramVersion: 12,
    nodes: withAgreement.nodes.filter(({ id }) => id !== removedCardId),
    connections: withAgreement.connections.filter(({ from, to }) => from !== removedCardId && to !== removedCardId),
  } : withAgreement;
  const withFieldSync = version < 13 ? addDiagramConnection(withoutTags, 13, {
    from: funnel.id, to: fields.id, label: 'Синхронизация полей', requiresAgreement: true,
  }) : withoutTags;
  const withTransfer = version < 14 ? markTransferForAgreement(withFieldSync) : withFieldSync;
  return {
    ...withTransfer,
    diagramVersion: 15,
    connections: withTransfer.connections.map((connection) => (
      connection.from === surveys.id && connection.to === candidate.id
        ? {
          ...connection, directed: true, requiresAgreement: undefined, approved: true,
          label: connection.label === 'Ответы анкеты' ? 'Ответы заполненных анкет' : connection.label,
        } : connection
    )),
  };
}

export const initialProjectBoard = withProjectDiagram({ nodes: [], connections: [] });

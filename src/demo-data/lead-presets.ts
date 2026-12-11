import { leadFields } from './leads';
import { leadsDemoProgramId, owners } from './programs';

export const comparisonLabels = {
  equals: 'Равно',
  'not-equals': 'Не равно',
  contains: 'Содержит',
  'not-contains': 'Не содержит',
  greater: 'Больше',
  less: 'Меньше',
  before: 'До',
  after: 'После',
  range: 'Диапазон',
  'one-of': 'Один из',
  any: 'Хотя бы одно',
  none: 'Ни одного',
  filled: 'Заполнено',
} as const;

export type PresetComparison = keyof typeof comparisonLabels;
export type PresetValue = string | string[];
export type PresetCondition = {
  id: string;
  field: string | null;
  comparison: PresetComparison | 'starts-with' | 'ends-with' | null;
  query: PresetValue;
};

export type LeadPresetFilter = {
  id: string;
  name: string;
  fieldIds?: string[];
  roles?: PresetRole[];
  conditions: PresetCondition[];
};

export function presetFilterNameError(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return 'Введите название фильтра';
  if ([...trimmed].length > 100) return 'Название фильтра должно быть не длиннее 100 символов';
}

export type PresetVisibility =
  | { kind: 'personal' }
  | { kind: 'shared'; audience: 'all' | 'selected'; recipients: string[]; roles?: PresetRole[] };

export const presetRoles = [
  { value: 'hr', label: 'HR' },
  { value: 'manager', label: 'HR с правом управления' },
] as const;
export type PresetRole = typeof presetRoles[number]['value'];

export function presetFilterAppliesToRole(filter: LeadPresetFilter, role: PresetRole) {
  return !filter.roles?.length || filter.roles.includes(role);
}

export type LeadPresetDraft = {
  name: string;
  selectionConditions?: PresetCondition[];
  filters: LeadPresetFilter[];
  columns: string[];
  columnOrder: string[];
  visibility: PresetVisibility;
};

export type LeadPreset = LeadPresetDraft & { id: string; author: string };
export type PresetDisplay = { id: string; hidden: boolean; disabledFilters?: string[]; disabledConditions?: string[] };

export const leadColumnOrder = leadFields.map(({ key }) => key);

export const demoProgramPermissions = {
  editCard: 'Редактировать данные кандидатов',
  hideCardField: 'Управлять видимостью полей профиля',
  lockCardField: 'Управлять блокировкой полей профиля',
  commentCardField: 'Управлять комментариями в профиле',
  changeCardStages: 'Менять этапы кандидатов',
  history: 'Просматривать историю кандидатов',
  template: 'Редактировать шаблон карточки',
  configure: 'Настраивать программу',
  assign: 'Назначать ответственного HR',
  exclude: 'Исключать кандидатов и менять причину',
};
export type DemoProgramPermission = keyof typeof demoProgramPermissions;
export type DemoPresetUser = {
  id: string;
  name: string;
  programs: string[];
  managedPrograms: string[];
  canAssignBaseFieldParameters?: boolean;
  permissions?: Partial<Record<DemoProgramPermission, string[]>>;
};

export const demoPresetUsers: DemoPresetUser[] = [
  ...owners.map((name, index) => ({
    id: name, name, managedPrograms: index === 0 || index === 2 ? ['polytech'] : [], programs: ['polytech'],
    canAssignBaseFieldParameters: index === 0,
  })),
  { id: 'Ирина Белова', name: 'Ирина Белова', managedPrograms: ['career'], programs: ['career'] },
  { id: 'Ольга Соколова', name: 'Ольга Соколова', managedPrograms: [], programs: ['polytech', 'career'] },
  ...['Иванова', 'Семёнова', 'Андреева', 'Макарова', 'Николаева', 'Крылова', 'Савельева', 'Егорова',
    'Леонова', 'Гордеева', 'Павлова', 'Миронова', 'Алексеева', 'Сорокина', 'Комарова', 'Данилова'].map((surname) => ({
    id: `Елена ${surname}`, name: `Елена ${surname}`, managedPrograms: [], programs: ['polytech'],
  })),
];

export function getPresetAccess(user: DemoPresetUser, programId: string) {
  if (programId === leadsDemoProgramId) {
    return { canRead: true, canManage: user.id === owners[0] || user.id === owners[2] };
  }
  const canRead = user.programs.includes(programId);
  return { canRead, canManage: canRead && user.managedPrograms.includes(programId) };
}

export function hasProgramPermission(user: DemoPresetUser, programId: string, permission: DemoProgramPermission) {
  const { canRead, canManage } = getPresetAccess(user, programId);
  return canRead && (user.permissions?.[permission]?.includes(programId) ?? canManage);
}

export function canApplyPreset(preset: LeadPreset, user: DemoPresetUser, programId: string) {
  const { canRead, canManage } = getPresetAccess(user, programId);
  return canRead && (preset.author === user.id || (preset.visibility.kind === 'shared'
    && (preset.visibility.audience === 'all' || preset.visibility.recipients.includes(user.id)
      || Boolean(preset.visibility.roles?.includes(canManage ? 'manager' : 'hr')))));
}

export function canEditPreset(preset: LeadPreset, userId: string, canManage: boolean) {
  return preset.visibility.kind === 'personal' ? preset.author === userId : canManage;
}

export function presetNameError(draft: LeadPresetDraft, author: string, presets: LeadPreset[], currentId?: string) {
  const name = draft.name.trim();
  if (!name) return 'Введите название пресета';
  if ([...name].length > 100) return 'Название пресета должно быть не длиннее 100 символов';
  if (presets.some((preset) => preset.id !== currentId
    && preset.visibility.kind === draft.visibility.kind
    && (preset.visibility.kind === 'shared' || preset.author === author)
    && preset.name.trim().toLocaleLowerCase('ru') === name.toLocaleLowerCase('ru'))) {
    return 'Пресет с таким названием уже есть';
  }
}

export const defaultLeadPreset: LeadPreset = {
  id: 'preset-new',
  author: demoPresetUsers[0].id,
  name: 'Новые',
  filters: [{ id: 'default', name: 'Новые кандидаты', conditions: [
    { id: 'new-stage', field: 'stage', comparison: 'equals', query: 'Новый' },
    { id: 'new-type', field: 'type', comparison: 'equals', query: 'Созданный' },
  ] }],
  columns: leadColumnOrder.slice(0, 5),
  columnOrder: leadColumnOrder,
  visibility: { kind: 'shared', audience: 'all', recipients: [] },
};

export const leadsDemoInterviewPresetId = 'preset-interviews';
export const leadsDemoCityFilterId = 'interview-city';
export const leadsDemoLeaderPresetId = 'preset-leader';

export const leadsDemoLeaderPreset: LeadPreset = {
  ...defaultLeadPreset,
  id: leadsDemoLeaderPresetId,
  name: 'Лидер',
  columns: leadColumnOrder,
  selectionConditions: [{ id: 'leader-type', field: 'type', comparison: 'equals', query: 'Созданный' }],
  filters: [{
    id: 'leader-city',
    name: 'Chips',
    fieldIds: ['city'],
    conditions: [{ id: 'leader-city-value', field: 'city', comparison: 'equals', query: 'Казань' }],
  }],
};

export const leadsDemoPresets: LeadPreset[] = [
  leadsDemoLeaderPreset,
  {
    ...defaultLeadPreset,
    id: leadsDemoInterviewPresetId,
    name: 'Собеседования',
    columns: ['name', 'stage', 'city', 'owner', 'phone'],
    columnOrder: ['name', 'stage', 'city', 'owner', 'phone'],
    filters: [
      { id: 'interview-stage', name: 'На собеседовании', conditions: [
        { id: 'interview-stage-value', field: 'stage', comparison: 'equals', query: 'Собеседование' },
      ] },
      { id: leadsDemoCityFilterId, name: 'Казань', conditions: [
        { id: 'interview-city-value', field: 'city', comparison: 'equals', query: 'Казань' },
      ] },
    ],
  },
  { ...defaultLeadPreset, columns: leadColumnOrder },
  {
    ...defaultLeadPreset,
    id: 'preset-education',
    name: 'Образование',
    columns: ['name', 'education/institutionName', 'education/graduationYear', 'city', 'stage'],
    columnOrder: ['name', 'education', 'education/institutionName', 'education/graduationYear', 'city', 'stage'],
    filters: [{ id: 'education-filled', name: 'Образование заполнено', conditions: [
      { id: 'education-filled-value', field: 'education', comparison: 'filled', query: 'true' },
    ] }],
  },
];

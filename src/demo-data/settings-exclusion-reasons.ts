export type SettingsExclusionProgram = {
  name: string;
  excludedCount: number;
};

export type SettingsExclusionReason = {
  id: string;
  name: string;
  blacklist: boolean;
  programs: SettingsExclusionProgram[];
  excludedCount: number;
};

function programs(...names: string[]): SettingsExclusionProgram[] {
  return names.map((name) => ({ name, excludedCount: 123 }));
}

/** Каталог причин в настройках (заполненный стейт из Figma 22638:84067). */
export const demoSettingsExclusionReasons: SettingsExclusionReason[] = [
  {
    id: 'reason-1',
    name: 'Не прошел собеседование',
    blacklist: false,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Кадровый резерв', 'Лидеры', 'Партнёры'),
    excludedCount: 123,
  },
  {
    id: 'reason-2',
    name: 'Отказ кандидата',
    blacklist: false,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Стажёры', 'Партнёры', 'Лидеры'),
    excludedCount: 123,
  },
  {
    id: 'reason-3',
    name: 'Не соответствует требованиям',
    blacklist: true,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Кадровый резерв', 'Лидеры', 'Стажёры'),
    excludedCount: 123,
  },
  {
    id: 'reason-4',
    name: 'Дубликат заявки',
    blacklist: false,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Стажёры', 'Партнёры', 'Кадровый резерв'),
    excludedCount: 123,
  },
  {
    id: 'reason-5',
    name: 'Не выходит на связь',
    blacklist: false,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Кадровый резерв', 'Лидеры', 'Партнёры'),
    excludedCount: 123,
  },
  {
    id: 'reason-6',
    name: 'Ошибка оператора',
    blacklist: true,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Стажёры', 'Партнёры', 'Лидеры'),
    excludedCount: 123,
  },
  {
    id: 'reason-7',
    name: 'Самоотвод',
    blacklist: false,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Кадровый резерв', 'Лидеры', 'Стажёры'),
    excludedCount: 123,
  },
  {
    id: 'reason-8',
    name: 'Истёк срок рассмотрения',
    blacklist: false,
    programs: programs('Алабуга Политех', 'IT-Старт', 'Стажёры', 'Партнёры', 'Кадровый резерв'),
    excludedCount: 123,
  },
];

export type ProgramExclusionCatalogItem = {
  id: string;
  name: string;
  blacklist: boolean;
};


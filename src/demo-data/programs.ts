type ProgramArchive = {
  date: string;
  author: string;
};

type ProgramCatalogEntry = {
  id: string;
  title: string;
  owner: string;
  archived?: ProgramArchive;
};

export type AccessibleProgram = ProgramCatalogEntry & { accessible: true; candidates: number; hr: number };
type RestrictedProgram = ProgramCatalogEntry & { accessible: false; candidates?: never; hr?: never };
export type Program = AccessibleProgram | RestrictedProgram;

export type ArchivedProgram = Program & { archived: ProgramArchive };

export const owners = ['Анна Орлова', 'Дмитрий Лебедев', 'Мария Волкова', 'Алексей Смирнов'];
export const leadsDemoProgramId = 'demo-leads';

export const demoPrograms: Program[] = [
  { id: 'polytech', title: 'Алабуга Политех', accessible: true, candidates: 284, hr: 12, owner: owners[0] },
  { id: leadsDemoProgramId, title: 'Демо «Лиды»', accessible: true, candidates: 83, hr: 22, owner: owners[0] },
  { id: 'career', title: 'Карьера Старт', accessible: false, owner: owners[1] },
  { id: 'internship', title: 'Стажировка', accessible: false, owner: owners[2] },
  { id: 'engineering', title: 'Инженерный набор', accessible: false, owner: owners[3] },
  { id: 'management', title: 'Школа управления', accessible: false, owner: owners[0] },
  { id: 'production', title: 'Производство', accessible: false, owner: owners[1] },
  { id: 'reserve', title: 'Кадровый резерв', accessible: false, owner: owners[2] },
  { id: 'logistics', title: 'Логистика', accessible: false, owner: owners[3] },
  { id: 'summer-internship', title: 'Летняя стажировка', accessible: false, owner: owners[1], archived: { date: '2025-10-23', author: owners[1] } },
  { id: 'production-reserve', title: 'Резерв производства', accessible: false, owner: owners[2], archived: { date: '2025-10-23', author: owners[2] } },
  { id: 'engineering-school', title: 'Инженерная школа', accessible: false, owner: owners[0], archived: { date: '2025-10-23', author: owners[0] } },
  { id: 'next-shift', title: 'Новая смена', accessible: false, owner: owners[3], archived: { date: '2025-10-23', author: owners[3] } },
  { id: 'professional-start', title: 'Профессиональный старт', accessible: false, owner: owners[1], archived: { date: '2025-10-23', author: owners[1] } },
];

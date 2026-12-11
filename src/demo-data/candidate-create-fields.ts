export type CandidateCreateField = {
  id: string;
  required: boolean;
  name: string;
};

export type CandidateCreateCatalogItem = {
  id: string;
  name: string;
};

export type CandidateFieldValue = CandidateCreateCatalogItem & { value: string };

export const demoCandidateCreateCatalog: CandidateCreateCatalogItem[] = [
  { id: 'full-name', name: 'ФИО' },
  { id: 'phone', name: 'Телефон' },
  { id: 'email', name: 'Email' },
  { id: 'birth-date', name: 'Дата рождения' },
  { id: 'city', name: 'Город' },
  { id: 'citizenship', name: 'Гражданство' },
  { id: 'experience', name: 'Опыт работы' },
  { id: 'source', name: 'Источник' },
  { id: 'comment', name: 'Комментарий' },
  { id: 'resume', name: 'Резюме' },
  { id: 'telegram', name: 'Telegram' },
];

/** Seeded rows for the filled «Создание кандидата» table state. */
export const demoCandidateCreateFields: CandidateCreateField[] = [
  { id: 'full-name', name: 'ФИО', required: true },
  { id: 'phone', name: 'Телефон', required: true },
  { id: 'email', name: 'Email', required: true },
  { id: 'birth-date', name: 'Дата рождения', required: true },
  { id: 'city', name: 'Город', required: false },
  { id: 'citizenship', name: 'Гражданство', required: true },
  { id: 'experience', name: 'Опыт работы', required: false },
  { id: 'source', name: 'Источник', required: true },
  { id: 'comment', name: 'Комментарий', required: false },
  { id: 'resume', name: 'Резюме', required: true },
];

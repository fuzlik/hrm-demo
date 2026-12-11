import type { CardSection, CardSectionField } from './card-sections';

export type SurveyContent = {
  description?: string;
  sections?: CardSection[];
};

export type Survey = SurveyContent & {
  id: string;
  title: string;
  createdAt: string;
  closedAt: string | null;
  views: number;
  responses: number;
};

const passportFields: CardSectionField[] = ([
  { catalogId: 'passport-series', name: 'Серия паспорта', position: 0, type: 'digits' },
  { catalogId: 'passport-scan', name: 'Скан паспорта', position: 1, type: 'file' },
  { catalogId: 'passport-number', name: 'Номер паспорта', position: 2, type: 'digits' },
  { catalogId: 'nameChangeProof', name: 'Документ о смене ФИО', position: 3, type: 'file',
    rule: { source: 'changedName', answers: ['yes'] } },
  { catalogId: 'passport-issuer', name: 'Кем выдан паспорт', position: 4, type: 'text' },
  { catalogId: 'issue-date', name: 'Дата выдачи паспорта', position: 6, type: 'date' },
  { catalogId: 'changedName', name: 'Меняли ли вы ФИО?', position: 8, type: 'boolean' },
] satisfies Omit<CardSectionField, 'id'>[]).map((field) => ({ ...field, id: field.catalogId, required: false }));

const passportContent: SurveyContent = {
  description: 'Паспортные данные и документы для поступления',
  sections: [{ id: 'passport', name: 'Паспортные данные', fields: passportFields }],
};

const polytechSurveys: Survey[] = [
  { id: 'application', title: 'Анкета абитуриента', createdAt: '2025-07-27', closedAt: null, views: 10293, responses: 10293 },
  { id: 'contacts', title: 'Контактные данные', createdAt: '2025-07-27', closedAt: null, views: 473, responses: 195 },
  { id: 'documents', title: 'Документы для поступления', createdAt: '2025-07-27', closedAt: null, views: 605, responses: 240,
    ...passportContent },
  { id: 'interview', title: 'Запись на собеседование', createdAt: '2025-07-24', closedAt: null, views: 582, responses: 156 },
  { id: 'open-day', title: 'День открытых дверей', createdAt: '2025-07-21', closedAt: '2025-08-03', views: 842, responses: 321 },
  { id: 'directions', title: 'Выбор направления', createdAt: '2025-07-20', closedAt: null, views: 458, responses: 102 },
  { id: 'education', title: 'Сведения об образовании', createdAt: '2025-07-18', closedAt: null, views: 305, responses: 112 },
  { id: 'housing', title: 'Заявка на общежитие', createdAt: '2025-07-17', closedAt: null, views: 492, responses: 272 },
  { id: 'parents', title: 'Анкета для родителей', createdAt: '2025-07-15', closedAt: null, views: 286, responses: 113 },
  { id: 'feedback', title: 'Обратная связь', createdAt: '2025-07-14', closedAt: '2025-07-31', views: 193, responses: 94 },
];

export function demoSurveys(programId: string) {
  return programId === 'polytech' ? polytechSurveys : [];
}

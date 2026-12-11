import { owners } from './programs';
import type { CandidateFieldValue } from './candidate-create-fields';

export const leadFields = [
  { key: 'type', title: 'Тип' },
  { key: 'name', title: 'ФИО' },
  { key: 'phone', title: 'Телефон' },
  { key: 'email', title: 'Email' },
  { key: 'city', title: 'Город' },
  { key: 'stage', title: 'Этап' },
  { key: 'owner', title: 'Ответственный' },
] as const;

export type LeadField = typeof leadFields[number]['key'];
export type Lead = Record<LeadField, string> & {
  id: string;
  excluded: boolean;
  telegram?: string;
  source?: string;
  tags?: string[];
  formValues?: CandidateFieldValue[];
  cardValues?: Record<string, unknown>;
};

const leadFormFieldIds = new Set(['full-name', 'phone', 'email', 'city']);

export function createCandidateLead(draft: CandidateFieldValue[]): Lead {
  const values = new Map(draft.map(({ id, value }) => [id, value]));
  return {
    id: crypto.randomUUID(),
    type: 'Созданный',
    name: values.get('full-name') ?? '',
    phone: values.get('phone') ?? '',
    email: values.get('email') ?? '',
    city: values.get('city') ?? '',
    stage: 'Новый',
    source: 'manual',
    owner: '',
    excluded: false,
    formValues: draft.filter(({ id }) => !leadFormFieldIds.has(id)),
  };
}

const candidates = [
  'Иван Зайцев', 'Елена Попова', 'Никита Романов', 'Алина Барова', 'Олег Крылов',
  'Софья Лукина', 'Павел Власов', 'Анна Мельник', 'Илья Серов', 'Юлия Белова',
  'Матвей Громов', 'Лидия Соколова', 'Даниил Лебедев',
];
const cities = ['Казань', 'Елабуга', 'Набережные Челны', 'Уфа', 'Пермь'];
const stages = ['Анкета', 'Собеседование', 'Проверка', 'Решение'];
export function leadStages(programId: string) {
  return programId === 'career' ? ['Новый', 'Скрининг', 'Интервью', 'Оффер'] : ['Новый', ...stages, 'Документы'];
}

const demoCardValues: Record<string, unknown>[] = [
  {
    salary: 10,
    snilsNumber: '00123',
    registrationAddress: 'Казань, ул. Баумана, 1',
    personalDataConsentAnswer: true,
    telegram: '@lead01',
    birthDate: '2002-02-16',
    interviewAt: '2025-11-18T10:30:00+03:00',
    physicalTrainingGroup: 'main',
    hasResidencePermit: false,
    isForeigner: false,
    skills: ['excel', 'sql'],
    personalDataConsent: 'Согласие.pdf',
    passportRegistrationScan: ['Разворот 1.pdf', 'Разворот 2.pdf'],
    education: [
      { institutionName: 'КФУ', graduationYear: 2022, diplomaScan: 'Диплом.pdf' },
      { institutionName: 'КНИТУ', graduationYear: 2025 },
    ],
  },
  {
    salary: 20,
    snilsNumber: '123',
    registrationAddress: 'Елабуга, ул. Ленина, 8',
    personalDataConsentAnswer: true,
    birthDate: '2003-08-04',
    interviewAt: '2025-11-21T16:00:00+03:00',
    physicalTrainingGroup: 'preparatory',
    hasResidencePermit: true,
    isForeigner: false,
    skills: ['excel', 'python'],
    education: [{ institutionName: 'КФУ', graduationYear: 2021 }, { institutionName: 'КФУ', graduationYear: 2020 }],
  },
  {
    salary: 0,
    physicalTrainingGroup: 'main',
    hasResidencePermit: false,
    isForeigner: true,
    skills: ['sql'],
    personalDataConsent: 'Согласие.pdf',
    education: [{ institutionName: 'КНИТУ', graduationYear: 2024 }],
  },
];

export function createDemoLeads(programId: string): Lead[] {
  const names = [...candidates, ...Array.from({ length: 72 }, (_, index) => {
    const [first, surname] = candidates[index % candidates.length].split(' ');
    return `${first} ${['Семенов', 'Кузнецов', 'Николаев', 'Матвеев', 'Титов', 'Алексеев'][Math.floor(index / candidates.length)]}${surname.endsWith('а') ? 'а' : ''}`;
  })];
  const programStages = leadStages(programId);
  return names.map((name, index) => {
    const number = String(index + 1).padStart(2, '0');
    return {
      id: `${programId}-${number}`,
      type: index === 8 ? 'Зарегистрированный' : 'Созданный',
      name,
      phone: `+7 000 000-00-${number}`,
      email: `lead${number}@demo.test`,
      city: cities[index % cities.length],
      stage: index === 0 ? 'Новый' : index === 10 ? programStages.at(-1)!
        : programId === 'career' ? programStages[1 + index % (programStages.length - 1)] : stages[index % stages.length],
      source: ['form', 'referral', 'manual'][index % 3],
      tags: index % 4 === 0 ? ['priority', 'documents'] : index % 3 === 0 ? ['documents'] : [],
      owner: programId === 'career' ? (index % 2 ? 'Ирина Белова' : 'Ольга Соколова') : owners[index % owners.length],
      excluded: index === 11 || index === 12,
      cardValues: demoCardValues[index],
    };
  });
}

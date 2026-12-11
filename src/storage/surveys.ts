import { demoSurveys, type Survey } from '../demo-data/surveys';
import { readSections } from './card-sections';

export const surveyStorageKey = (programId: string) => `hrm.surveys.v1.${programId}`;

function isDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

function isSurvey(value: unknown): value is Survey {
  if (!value || typeof value !== 'object') return false;
  const { id, title, createdAt, closedAt, views, responses } = value as Partial<Survey>;
  return typeof id === 'string' && Boolean(id) && typeof title === 'string' && Boolean(title.trim())
    && isDate(createdAt) && (closedAt === null || isDate(closedAt))
    && typeof views === 'number' && Number.isSafeInteger(views) && views >= 0
    && typeof responses === 'number' && Number.isSafeInteger(responses) && responses >= 0;
}

export function readProgramSurveys(programId: string): Survey[] {
  const demo = demoSurveys(programId);
  let surveys = demo;
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(surveyStorageKey(programId)) ?? 'null');
    if (Array.isArray(stored) && stored.every(isSurvey)) surveys = stored;
  } catch {
    // Show the initial demo data when the browser snapshot is unavailable.
  }
  return surveys.map((survey) => {
    const sample = demo.find(({ id }) => id === survey.id);
    return {
      ...survey,
      description: typeof survey.description === 'string' ? survey.description : sample?.description,
      sections: readSections(survey.sections ?? sample?.sections),
    };
  });
}

export function updateProgramSurveys(programId: string, update: (current: Survey[]) => Survey[]): Promise<Survey[]> {
  const key = surveyStorageKey(programId);
  const save = () => {
    const next = update(readProgramSurveys(programId));
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  };
  return navigator.locks ? navigator.locks.request(key, save) : Promise.resolve().then(save);
}

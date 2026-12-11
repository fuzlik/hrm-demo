import { leadsDemoProgramId } from '../demo-data/programs';

const basePath = import.meta.env.BASE_URL;
const programsPath = `${basePath}programs/`;
const settingsPath = `${basePath}settings`;
const fieldsPath = `${basePath}fields`;
const leadsDemoPath = `${basePath}demo/leads`;
const programSections = ['leads', 'fields', 'cards', 'surveys', 'project-link', 'settings'] as const;

export type ProgramSection = (typeof programSections)[number];
export type AppSection = 'programs' | 'settings' | 'fields';
export type SettingsSection = 'exclusions' | 'candidate' | 'duplicate-keys';

export function isProgramSection(section: string | undefined): section is ProgramSection {
  return programSections.some((value) => value === section);
}

export function programsHref() {
  return `${basePath}${window.location.search}`;
}

export function settingsHref() {
  return `${settingsPath}${window.location.search}`;
}

export function fieldsHref() {
  return `${fieldsPath}${window.location.search}`;
}

export function readProgramSettingsSection(): SettingsSection {
  const section = new URLSearchParams(window.location.search).get('settings');
  return section === 'exclusions' || section === 'duplicate-keys' ? section : 'candidate';
}

export function programSettingsHref(programId: string, section: SettingsSection) {
  const url = new URL(programHref(programId, 'settings'), window.location.origin);
  if (section === 'candidate') url.searchParams.delete('settings');
  else url.searchParams.set('settings', section);
  return url.pathname + url.search;
}

export function programHref(id: string, section: ProgramSection = 'leads') {
  if (id === leadsDemoProgramId && section === 'leads') return `${leadsDemoPath}${window.location.search}`;
  const path = section === 'leads' ? `${programsPath}${id}` : `${programsPath}${id}/${section}`;
  return `${path}${window.location.search}`;
}

export function candidateProfileHref(programId: string, candidateId: string) {
  return `${programsPath}${programId}/leads/${encodeURIComponent(candidateId)}${window.location.search}`;
}

export function surveyHref(programId: string, surveyId: string) {
  return `${programsPath}${programId}/surveys/${encodeURIComponent(surveyId)}${window.location.search}`;
}

export function surveyBuilderHref(programId: string, surveyId?: string) {
  const path = surveyId ? `${encodeURIComponent(surveyId)}/edit` : 'new';
  return `${programsPath}${programId}/surveys/${path}${window.location.search}`;
}

export function readSurveyBuilder(): { id?: string } | null {
  if (!window.location.pathname.startsWith(programsPath)) return null;
  const [, section, id, mode, extra] = window.location.pathname.slice(programsPath.length).replace(/\/$/, '').split('/');
  if (section !== 'surveys' || !id || extra !== undefined) return null;
  if (id === 'new' && mode === undefined) return {};
  if (mode !== 'edit') return null;
  try { return { id: decodeURIComponent(id) }; } catch { return null; }
}

export function readSurveyId() {
  if (!window.location.pathname.startsWith(programsPath)) return null;
  const [, section, id, extra] = window.location.pathname.slice(programsPath.length).replace(/\/$/, '').split('/');
  if (section !== 'surveys' || !id || id === 'new' || extra !== undefined) return null;
  try { return decodeURIComponent(id); } catch { return null; }
}

export function readCandidateProfileId() {
  if (!window.location.pathname.startsWith(programsPath)) return null;
  const [, section, id, extra] = window.location.pathname.slice(programsPath.length).replace(/\/$/, '').split('/');
  if (section !== 'leads' || !id || extra !== undefined) return null;
  try { return decodeURIComponent(id); } catch { return null; }
}

export function readCandidateCardId() {
  const { pathname } = window.location;
  if (!pathname.startsWith(programsPath)) return null;
  const [, section, mode, id, extra] = pathname.slice(programsPath.length).replace(/\/$/, '').split('/');
  if (section !== 'cards' || mode !== 'candidate' || !id || extra !== undefined) return null;
  try { return decodeURIComponent(id); } catch { return null; }
}

export function readAppSection(): AppSection {
  const { pathname } = window.location;
  if (pathname === settingsPath || pathname.startsWith(`${settingsPath}/`)) return 'settings';
  if (pathname === fieldsPath || pathname === `${fieldsPath}/`) return 'fields';
  return 'programs';
}

export function readProgramId() {
  const { pathname } = window.location;
  if (pathname === leadsDemoPath || pathname === `${leadsDemoPath}/`) return leadsDemoProgramId;
  if (!pathname.startsWith(programsPath)) return null;
  const [id] = pathname.slice(programsPath.length).replace(/\/$/, '').split('/');
  return id || null;
}

export function readProgramSection(): ProgramSection {
  const { pathname } = window.location;
  if (!pathname.startsWith(programsPath)) return 'leads';
  const [, section] = pathname.slice(programsPath.length).replace(/\/$/, '').split('/');
  return isProgramSection(section) ? section : 'leads';
}

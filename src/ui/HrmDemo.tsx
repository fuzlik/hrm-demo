import {
  Button,
  Header,
  Label,
  Plug,
  Sidebar,
  Text,
  TextVariant,
  TextWeight,
  ThemeSwitcher,
  useScreenSize,
  useUiController,
  type SidebarItem,
} from '@games-alabuga/ui-kit-dev-redesign';
import { CircleCheck, ClipboardType, Filter, KeyRound, Layers, Link, List, Settings, UserPlus } from 'lucide-react';
import { lazy, useCallback, useEffect, useMemo, useRef, useState, type MouseEventHandler } from 'react';
import { demoPrograms, type AccessibleProgram, type ArchivedProgram, type Program } from '../demo-data/programs';
import { demoPresetUsers, getPresetAccess, hasProgramPermission } from '../demo-data/lead-presets';
import { boardSections, type BoardSectionOption } from '../scenario/project-board';
import { demoPresetAccessKey, readDemoPresetUsers } from '../storage/demo-preset-access';
import { ApplicationLayout } from './ApplicationLayout';
import { showCardTemplateLeaveWarning } from './CardTemplateLeaveWarning';
import { HolidayHat } from './HolidayDecor';
import { ProgramAccountMenu } from './ProgramAccountMenu';
import { ProgramsTable } from './ProgramsTable';
import { ScreenBoundary } from './ScreenBoundary';
import type { CandidateFormLeaveGuard } from './SettingsCandidateCreate';
import {
  fieldsHref,
  isProgramSection,
  programHref,
  programSettingsHref,
  programsHref,
  readAppSection,
  readCandidateCardId,
  readCandidateProfileId,
  readProgramId,
  readProgramSection,
  readProgramSettingsSection,
  readSurveyBuilder,
  readSurveyId,
  settingsHref,
  surveyBuilderHref,
  type AppSection,
} from './hrmNavigation';
import './hrm.css';

const CandidateCardPage = lazy(() => import('./CardDisplay').then(({ CandidateCardPage }) => ({ default: CandidateCardPage })));
const ProgramCards = lazy(() => import('./ProgramCards').then(({ ProgramCards }) => ({ default: ProgramCards })));
const ProgramFields = lazy(() => import('./ProgramFields').then(({ ProgramFields }) => ({ default: ProgramFields })));
const PlatformFields = lazy(() => import('./ProgramFields').then(({ PlatformFields }) => ({ default: PlatformFields })));
const ProgramLeads = lazy(() => import('./ProgramLeads').then(({ ProgramLeads }) => ({ default: ProgramLeads })));
const ProgramSurveys = lazy(() => import('./ProgramSurveys').then(({ ProgramSurveys }) => ({ default: ProgramSurveys })));
const SurveyBuilder = lazy(() => import('./SurveyBuilder').then(({ SurveyBuilder }) => ({ default: SurveyBuilder })));
const ProjectBoard = lazy(() => import('./ProjectBoard').then(({ ProjectBoard }) => ({ default: ProjectBoard })));
const SettingsExclusions = lazy(() => import('./SettingsExclusions').then(({ SettingsExclusions }) => ({ default: SettingsExclusions })));

const navigation: SidebarItem[] = [
  { id: 'programs', label: 'Программы', icon: Layers },
  { id: 'access', label: 'Доступ', icon: KeyRound },
  { id: 'settings', label: 'Настройки', icon: Settings },
  { id: 'fields', label: 'Библиотека полей', icon: List },
];

const projectLinkLabel = 'Связь проекта';

const programNavigation = [
  { id: 'leads', label: 'Лиды', icon: UserPlus },
  { id: 'funnel', label: 'Воронка 1С: ТУ', icon: Filter },
  { id: 'fields', label: 'Библиотека полей', icon: List },
  { id: 'cards', label: 'Карточки кандидата', icon: CircleCheck },
  { id: 'surveys', label: 'Анкеты', icon: ClipboardType },
  { id: 'settings', label: 'Настройки', icon: Settings },
  { id: 'project-link', label: projectLinkLabel, icon: Link },
] satisfies SidebarItem[];

const projectBoardSections = boardSections.flatMap((value): BoardSectionOption[] => {
  if (value === 'programs') return [{ value, label: 'Программы' }];
  if (value === 'exclusions') return [{ value, label: 'Причины исключений' }];
  if (value === 'candidate-create') return [{ value, label: 'Создание кандидата' }];
  if (value === 'platform-settings') return [{ value, label: 'Настройки HRM' }];
  if (value === 'platform-exclusions') return [{ value, label: 'Общие причины исключений' }];
  const item = programNavigation.find(({ id }) => id === value);
  return item ? [{ value, label: item.label }] : [];
});

const assets = `${import.meta.env.BASE_URL}hrm/`;
const desktopPreview = new URLSearchParams(window.location.search).get('view') === 'desktop';
const platformUrl = import.meta.env.VITE_HR_PLATFORM_URL || `${import.meta.env.BASE_URL}?view=desktop`;

function DesktopOnlyNotice() {
  return (
    <div className="desktop-only-notice">
      <Plug
        imageItem={<img className="desktop-only-artwork" src={`${assets}desktop-only.png`} alt="" width={375} height={193} />}
        title={<Text as="h1" variant={TextVariant.B1} weight={TextWeight.Semibold}>Доступно только с компьютера</Text>}
        subtitle="Откройте HRM в браузере на компьютере, чтобы продолжить работу."
        actionSlot={(
          <Button asChild size="sm" type="fill" color="brand">
            <a href={platformUrl}>Перейти к HR платформе</a>
          </Button>
        )}
      />
    </div>
  );
}

export function HrmDemo({ holidayEffectsEnabled, onHolidayEffectsChange }: {
  holidayEffectsEnabled: boolean;
  onHolidayEffectsChange: (enabled: boolean) => void;
}) {
  const { isMobile } = useScreenSize();
  const { showAlert } = useUiController();
  const [appSection, setAppSection] = useState<AppSection>(readAppSection);
  const [programId, setProgramId] = useState(readProgramId);
  const [section, setSection] = useState(readProgramSection);
  const [settingsSection, setSettingsSection] = useState(readProgramSettingsSection);
  const [candidateId, setCandidateId] = useState(readCandidateCardId);
  const [profileId, setProfileId] = useState(readCandidateProfileId);
  const [surveyId, setSurveyId] = useState(readSurveyId);
  const [surveyBuilder, setSurveyBuilder] = useState(readSurveyBuilder);
  const [users, setUsers] = useState(readDemoPresetUsers);
  const [userId, setUserId] = useState(() => {
    try { return sessionStorage.getItem('hrm.demo-user') ?? demoPresetUsers[0].id; }
    catch { return demoPresetUsers[0].id; }
  });
  const templateDirty = useRef(false);
  const formLeaveGuard = useRef<CandidateFormLeaveGuard | null>(null);
  const routeIndex = useRef(0);
  const routeHref = useRef(window.location.href);
  const user = users.find(({ id }) => id === userId) ?? users[0];
  const catalog = useMemo(() => demoPrograms.map((entry): Program => {
    const { canRead } = getPresetAccess(user, entry.id);
    return canRead ? { ...entry, accessible: true, candidates: entry.candidates ?? 83, hr: entry.hr ?? 2 }
      : { ...entry, accessible: false, candidates: undefined, hr: undefined };
  }), [user]);
  const program = catalog.find((entry): entry is AccessibleProgram | ArchivedProgram => (
    entry.id === programId && entry.accessible
  ));
  const showCandidateCard = Boolean(candidateId && program?.accessible && !program.archived);
  const canEditTemplate = Boolean(program && !program.archived && hasProgramPermission(user, program.id, 'template'));
  const canConfigureProgram = Boolean(program && !program.archived && hasProgramPermission(user, program.id, 'configure'));
  const showNotice = isMobile && !desktopPreview && !showCandidateCard;
  const showPlatformSettings = !showNotice && appSection === 'settings';
  const showPlatformFields = !showNotice && appSection === 'fields';
  const inProgram = Boolean(program && !showNotice && appSection === 'programs');
  const showProgramSettings = inProgram && section === 'settings';
  const showSettings = showPlatformSettings || showProgramSettings;
  const showProgramContent = inProgram && !showProgramSettings;
  const showCandidateProfile = Boolean(inProgram && section === 'leads' && profileId);
  const activeSection = inProgram ? section : appSection;
  const compactProgramSidebar = inProgram && (section === 'cards' || section === 'project-link');
  const sidebarCollapsed = showSettings || compactProgramSidebar;

  const onTemplateDirtyChange = useCallback((dirty: boolean) => { templateDirty.current = dirty; }, []);
  const onFormGuardChange = useCallback((guard: CandidateFormLeaveGuard | null) => { formLeaveGuard.current = guard; }, []);
  const confirmLeavingTemplate = useCallback((leave: () => void) => {
    if (formLeaveGuard.current) formLeaveGuard.current(leave);
    else if (templateDirty.current) showCardTemplateLeaveWarning(leave);
    else leave();
  }, []);

  function switchUser(id: string) {
    if (id === user.id) return;
    confirmLeavingTemplate(() => {
      setUserId(id);
      try { sessionStorage.setItem('hrm.demo-user', id); } catch { /* The current page can still switch accounts. */ }
    });
  }

  useEffect(() => {
    function refreshAccess(event: StorageEvent) {
      if (!event.key || event.key === demoPresetAccessKey) setUsers(readDemoPresetUsers());
    }
    window.addEventListener('storage', refreshAccess);
    return () => window.removeEventListener('storage', refreshAccess);
  }, []);

  const syncRoute = useCallback((href?: string) => {
    if (href) {
      const nextIndex = routeIndex.current + 1;
      window.history.pushState({ hrmRouteIndex: nextIndex }, '', href);
      routeIndex.current = nextIndex;
    }
    routeHref.current = window.location.href;
    setAppSection(readAppSection());
    setProgramId(readProgramId());
    setSection(readProgramSection());
    setSettingsSection(readProgramSettingsSection());
    setCandidateId(readCandidateCardId());
    setProfileId(readCandidateProfileId());
    setSurveyId(readSurveyId());
    setSurveyBuilder(readSurveyBuilder());
  }, []);

  useEffect(() => {
    const { history } = window;
    routeIndex.current = history.state?.hrmRouteIndex ?? 0;
    history.replaceState({ ...history.state, hrmRouteIndex: routeIndex.current }, '');
    let restoredRoute: { index: number; offset: number } | undefined;
    let approvedIndex: number | undefined;

    function onPopState(event: PopStateEvent) {
      const nextIndex: number | undefined = event.state?.hrmRouteIndex;
      if (restoredRoute && nextIndex === routeIndex.current && window.location.href === routeHref.current) {
        const destination = restoredRoute;
        restoredRoute = undefined;
        confirmLeavingTemplate(() => {
          approvedIndex = destination.index;
          history.go(destination.offset);
        });
        return;
      }

      const approved = approvedIndex !== undefined && approvedIndex === nextIndex;
      approvedIndex = undefined;
      const previousRoute = new URL(routeHref.current);
      const leavingRoute = window.location.pathname !== previousRoute.pathname
        || new URLSearchParams(window.location.search).get('settings') !== previousRoute.searchParams.get('settings');
      if (leavingRoute && (templateDirty.current || formLeaveGuard.current) && !approved) {
        if (nextIndex !== undefined && nextIndex !== routeIndex.current) {
          // Restore the editor's URL before opening the dialog so cancellation preserves Forward.
          const offset = nextIndex - routeIndex.current;
          restoredRoute = { index: nextIndex, offset };
          history.go(-offset);
        } else {
          const href = window.location.href;
          history.pushState({ hrmRouteIndex: routeIndex.current }, '', routeHref.current);
          confirmLeavingTemplate(() => syncRoute(href));
        }
        return;
      }
      if (nextIndex !== undefined) routeIndex.current = nextIndex;
      syncRoute();
    }

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [confirmLeavingTemplate, syncRoute]);

  useEffect(() => {
    const requiresConfiguration = section === 'settings' || Boolean(surveyBuilder);
    if (!programId || showPlatformSettings || (program && (!requiresConfiguration || canConfigureProgram))) return;
    if (program) {
      window.history.replaceState(window.history.state, '', programHref(program.id, surveyBuilder ? 'surveys' : 'leads'));
      syncRoute();
      showAlert({ type: 'info', message: surveyBuilder ? 'Нет доступа к конструктору анкет.' : 'Нет доступа к настройкам программы.' });
      return;
    }
    window.history.replaceState(window.history.state, '', programsHref());
    syncRoute();
    showAlert({ type: 'info', message: 'Нет доступа к программе.' });
  }, [canConfigureProgram, program, programId, section, showAlert, showPlatformSettings, surveyBuilder, syncRoute]);

  const navigateTo = useCallback((href: string) => {
    confirmLeavingTemplate(() => syncRoute(href));
  }, [confirmLeavingTemplate, syncRoute]);

  const navigate = useCallback<MouseEventHandler<HTMLAnchorElement>>((event) => {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    navigateTo(event.currentTarget.href);
  }, [navigateTo]);

  const title = showCandidateCard ? program!.title : inProgram ? `HRM × ${program!.title}` : 'HRM';
  const headerTitle = holidayEffectsEnabled ? <HolidayHat title={title} /> : title;

  if (showProgramContent && program && canConfigureProgram && surveyBuilder) {
    return (
      <ApplicationLayout fill header={null}>
        <ScreenBoundary key={`${program.id}/${surveyBuilder.id ?? 'new'}`}>
          <SurveyBuilder programId={program.id} surveyId={surveyBuilder.id} onDirtyChange={onTemplateDirtyChange}
            onClose={() => navigateTo(programHref(program.id, 'surveys'))} />
        </ScreenBoundary>
      </ApplicationLayout>
    );
  }

  return (
    <ApplicationLayout
      fill
      header={showCandidateProfile ? null : (
        <Header
          role="presentation"
          title={inProgram && program!.archived ? (
            <span className="archived-program-title">
              <span>{headerTitle}</span>
              <span className="archived-program-status">
                <Label size="sm" type="flat" color="danger" rounded>Программа архивная</Label>
              </span>
            </span>
          ) : headerTitle}
          showMenuButton={false}
          showNotification={!isMobile && !(inProgram && section !== 'settings')}
          showThemeSwitcher={showCandidateCard || !inProgram && !isMobile}
          topSlot={!showNotice && !showCandidateCard && (
            <div className="program-header-actions">
              {inProgram && !isMobile && <ThemeSwitcher size="xs" />}
              <ProgramAccountMenu avatarSize={isMobile ? 28 : 40} onPrograms={() => navigateTo(programsHref())}
                user={user} users={users} onSwitchUser={switchUser} onAccessChange={() => setUsers(readDemoPresetUsers())}
                holidayEffectsEnabled={holidayEffectsEnabled} onHolidayEffectsChange={onHolidayEffectsChange} />
            </div>
          )}
        />
      )}
      sidebar={isMobile || showCandidateCard || showCandidateProfile ? undefined : (
        <Sidebar
          key={`sidebar-${inProgram ? 'program' : 'platform'}-${sidebarCollapsed ? 'collapsed' : 'expanded'}`}
          className={compactProgramSidebar ? 'hrm-sidebar hrm-sidebar-compact' : 'hrm-sidebar'}
          role="presentation"
          defaultCollapsed={sidebarCollapsed}
          activeItemId={activeSection}
          items={inProgram ? programNavigation.filter(({ id }) => id !== 'settings' || canConfigureProgram) : navigation}
          onItemClick={(item) => {
            if (item === activeSection && !profileId && !surveyId) return;
            if (item === 'settings') {
              navigateTo(inProgram ? programHref(program!.id, 'settings') : settingsHref());
              return;
            }
            if (item === 'programs') {
              navigateTo(programsHref());
              return;
            }
            if (inProgram && isProgramSection(item)) {
              navigateTo(programHref(program!.id, item));
              return;
            }
            if (item === 'fields') {
              navigateTo(fieldsHref());
              return;
            }
            showAlert({
              type: 'info',
              message: inProgram
                ? `В демо доступны разделы «Лиды», «Библиотека полей», «Карточки кандидата», «Анкеты», «Настройки» и «${projectLinkLabel}».`
                : 'В демо доступны разделы «Программы», «Настройки» и «Библиотека полей».',
            });
          }}
        />
      )}
    >
      {showNotice ? <DesktopOnlyNotice /> : (
        <ScreenBoundary key={`${appSection}/${programId}/${section}/${candidateId}`}>
          {!inProgram && !showSettings && !showPlatformFields && <ProgramsTable key={`${user.id}/${user.programs.join(',')}`} catalog={catalog}
            user={user} users={users} hidden={false} onNavigate={navigate} />}
          {showSettings && (
            <SettingsExclusions
              key={showProgramSettings ? program?.id : 'platform'}
              programId={showProgramSettings ? program?.id : undefined}
              section={showProgramSettings ? settingsSection : 'exclusions'}
              onSectionChange={(target) => {
                if (showProgramSettings && program && target !== settingsSection) {
                  navigateTo(programSettingsHref(program.id, target));
                }
              }}
              onGuardChange={onFormGuardChange}
            />
          )}
          {showProgramContent && section === 'leads' && <ProgramLeads key={`${program!.id}/${user.id}`} program={program!} user={user} users={users}
            profileId={profileId} onNavigate={navigateTo} />}
          {showProgramContent && section === 'fields' && <ProgramFields key={program!.id} program={program!} />}
          {showPlatformFields && <PlatformFields canEdit={Boolean(user.canAssignBaseFieldParameters)} />}
          {showProgramContent && section === 'surveys' && (
            <ProgramSurveys key={`${program!.id}/${user.id}`} programId={program!.id} canManage={canConfigureProgram}
              surveyId={surveyId} onCloseSurvey={() => navigateTo(programHref(program!.id, 'surveys'))}
              onOpenBuilder={(id) => navigateTo(surveyBuilderHref(program!.id, id))} />
          )}
          {showProgramContent && section === 'project-link' && (
            <ProjectBoard programId={program!.id} label={projectLinkLabel} onNavigate={navigate}
              sections={projectBoardSections.filter(({ value }) => canConfigureProgram
                || (value !== 'settings' && value !== 'exclusions' && value !== 'candidate-create'))} />
          )}
          {showProgramContent && section === 'cards' && (candidateId && showCandidateCard
            ? <CandidateCardPage key={`${program!.id}/${candidateId}`} programId={program!.id} candidateId={candidateId} />
            : <ProgramCards key={`${program!.id}/${user.id}/${canEditTemplate}`}
              programId={program!.id} user={user} canEdit={canEditTemplate} onDirtyChange={onTemplateDirtyChange} />)}
        </ScreenBoundary>
      )}
    </ApplicationLayout>
  );
}

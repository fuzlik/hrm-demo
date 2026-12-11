import { AccountMenu, Avatar, Button, CheckBox, ListItem, Modal, Select, Switcher, useUiController } from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronRight, Headphones, KeyRound, Layers, Settings, Snowflake, UserRound, X } from 'lucide-react';
import { useId, useState } from 'react';
import { demoPrograms } from '../demo-data/programs';
import { demoProgramPermissions, hasProgramPermission, type DemoPresetUser, type DemoProgramPermission } from '../demo-data/lead-presets';
import { writeDemoPresetUser } from '../storage/demo-preset-access';

const avatar = `${import.meta.env.BASE_URL}hrm/avatar.jpg`;
const demoAccessPrograms = demoPrograms.filter(({ id }) => id === 'polytech' || id === 'career');

export function ProgramAccountMenu({
  avatarSize, onPrograms, user, users, onSwitchUser, onAccessChange, holidayEffectsEnabled, onHolidayEffectsChange,
}: {
  avatarSize: number; onPrograms: () => void; user: DemoPresetUser; users: DemoPresetUser[];
  onSwitchUser: (id: string) => void; onAccessChange: () => void;
  holidayEffectsEnabled: boolean; onHolidayEffectsChange: (enabled: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [accountDialog, setAccountDialog] = useState(false);
  const [accessDraft, setAccessDraft] = useState<DemoPresetUser | null>(null);
  const holidayEffectsId = useId();
  const { showAlert } = useUiController();
  const options = users.map(({ id, name }) => ({ value: id, label: name }));

  function showDemoMessage(message: string) {
    setOpen(false);
    showAlert({ type: 'info', message });
  }

  return (
    <>
      <AccountMenu
        isOpen={open}
        setIsOpen={setOpen}
        src={avatar}
        fullName={user.name}
        avatarProps={{ alt: '', withBorder: true }}
        showTheme={false}
        trigger={(
          <button type="button" className="program-account-trigger" aria-label="Меню аккаунта">
            <Avatar size={avatarSize} src={avatar} withBorder alt="" />
          </button>
        )}
        actionSlot={(
          <div className="program-account-actions">
            <Button className="program-account-close" size="xs" type="flat" color="inverse" iconOnly={X}
              aria-label="Закрыть меню аккаунта" onClick={() => setOpen(false)} />
            <ListItem size="md" title="К программам" iconLeft={Layers} iconRight={ChevronRight}
              onClick={() => { setOpen(false); onPrograms(); }} />
            <ListItem size="md" title="Сменить демо-аккаунт" iconLeft={UserRound}
              onClick={() => { setOpen(false); setAccountDialog(true); }} />
            <ListItem size="md" title="Права демо-аккаунтов" iconLeft={KeyRound}
              onClick={() => { setOpen(false); setAccessDraft(user); }} />
            <ListItem size="md" title="Настройки" iconLeft={Settings} iconRight={ChevronRight}
              onClick={() => showDemoMessage('Настройки аккаунта доступны в рабочей версии HRM.')} />
            <div className="program-account-effects">
              <label htmlFor={holidayEffectsId}>
                <Snowflake size={20} aria-hidden="true" />
                Праздничные эффекты
              </label>
              <Switcher id={holidayEffectsId} role="switch" size="sm" checked={holidayEffectsEnabled}
                onChange={(event) => onHolidayEffectsChange(event.currentTarget.checked)} />
            </div>
            <ListItem size="md" title="Поддержка" iconLeft={Headphones} iconRight={ChevronRight}
              onClick={() => showDemoMessage('Поддержка доступна в рабочей версии HRM.')} />
          </div>
        )}
        logoutFn={() => showDemoMessage('Демо работает без входа в аккаунт.')}
      />
      {accountDialog && <Modal open size="sm" title="Сменить демо-аккаунт" onOpenChange={setAccountDialog}>
        <Select size="md" label="Аккаунт HR" value={user.id} options={options} onValueChange={(id) => {
          if (!id) return;
          onSwitchUser(id);
          setAccountDialog(false);
        }} />
      </Modal>}
      {accessDraft && <Modal open size="sm" title="Права демо-аккаунтов"
        onOpenChange={(open) => { if (!open) setAccessDraft(null); }}
        bottomSlot={<div className="lead-preset-create-actions">
          <Button size="sm" type="flat" color="inverse" onClick={() => setAccessDraft(null)}>Отмена</Button>
          <Button size="sm" type="fill" color="brand" onClick={() => {
            try {
              writeDemoPresetUser(accessDraft);
              onAccessChange();
              setAccessDraft(null);
              showAlert({ type: 'success', message: 'Права обновлены' });
            } catch {
              showAlert({ type: 'error', message: 'Не удалось сохранить права' });
            }
          }}>Сохранить</Button>
        </div>}>
        <div className="preset-form-fields">
          <Select size="md" label="Аккаунт HR" value={accessDraft.id} options={options} onValueChange={(id) => {
            const next = users.find((employee) => employee.id === id);
            if (next) setAccessDraft(next);
          }} />
          {demoAccessPrograms.map(({ id, title }) => {
            const canRead = accessDraft.programs.includes(id);
            const canManage = accessDraft.managedPrograms.includes(id);
            return (
              <fieldset key={id} className="preset-access-program">
                <legend>{title}</legend>
                <CheckBox size="sm" label="Доступ к лидам" checked={canRead}
                  onChange={() => setAccessDraft({
                    ...accessDraft,
                    programs: canRead ? accessDraft.programs.filter((program) => program !== id) : [...accessDraft.programs, id],
                  })} />
                <CheckBox size="sm" label="Управление общими пресетами" checked={canManage}
                  onChange={() => setAccessDraft({
                    ...accessDraft,
                    managedPrograms: canManage
                      ? accessDraft.managedPrograms.filter((program) => program !== id) : [...accessDraft.managedPrograms, id],
                  })} />
                <details>
                  <summary>Права в программе</summary>
                  {(Object.entries(demoProgramPermissions) as [DemoProgramPermission, string][]).map(([permission, label]) => {
                    const checked = hasProgramPermission(accessDraft, id, permission);
                    return <CheckBox key={permission} size="sm" label={label} checked={checked} disabled={!canRead}
                      onChange={() => {
                        const programs = accessDraft.permissions?.[permission] ?? accessDraft.managedPrograms;
                        setAccessDraft({ ...accessDraft, permissions: { ...accessDraft.permissions,
                          [permission]: checked ? programs.filter((program) => program !== id) : [...programs, id],
                        } });
                      }} />;
                  })}
                </details>
              </fieldset>
            );
          })}
        </div>
      </Modal>}
    </>
  );
}

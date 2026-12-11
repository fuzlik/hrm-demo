import { demoPresetUsers, demoProgramPermissions, type DemoPresetUser, type DemoProgramPermission } from '../demo-data/lead-presets';

export const demoPresetAccessKey = 'hrm.demo-preset-access';

export function readDemoPresetUsers(): DemoPresetUser[] {
  try {
    const stored = JSON.parse(localStorage.getItem(demoPresetAccessKey) ?? '{}') as Record<string, Partial<DemoPresetUser>>;
    return demoPresetUsers.map((user) => {
      const entry = stored[user.id];
      return {
        ...user,
        managedPrograms: Array.isArray(entry?.managedPrograms)
          ? entry.managedPrograms.filter((program) => typeof program === 'string') : user.managedPrograms,
        programs: Array.isArray(entry?.programs) ? entry.programs.filter((program) => typeof program === 'string') : user.programs,
        permissions: Object.fromEntries((Object.keys(demoProgramPermissions) as DemoProgramPermission[]).flatMap((permission) => {
          const programs = entry?.permissions?.[permission];
          return Array.isArray(programs) ? [[permission, programs.filter((program) => typeof program === 'string')]] : [];
        })),
      };
    });
  } catch {
    return demoPresetUsers;
  }
}

export function writeDemoPresetUser(user: DemoPresetUser) {
  const stored = JSON.parse(localStorage.getItem(demoPresetAccessKey) ?? '{}') as Record<string, Partial<DemoPresetUser>>;
  localStorage.setItem(demoPresetAccessKey, JSON.stringify({
    ...stored, [user.id]: { managedPrograms: user.managedPrograms, programs: user.programs, permissions: user.permissions },
  }));
}

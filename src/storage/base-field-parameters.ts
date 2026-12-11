import { baseFieldParameters, platformFieldCatalog, type BaseFieldParameter } from '../demo-data/platform-fields';

export const baseFieldParametersKey = 'hrm.base-field-parameters.v1';
export type BaseFieldAssignments = Record<string, BaseFieldParameter | undefined>;

const activeFieldKeys = new Set(platformFieldCatalog.fields.filter(({ status }) => status !== 'Удаленное').map(({ key }) => key));

export function readBaseFieldParameters(): BaseFieldAssignments {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(baseFieldParametersKey) ?? 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    const used = new Set<BaseFieldParameter>();
    return Object.fromEntries(Object.entries(saved).flatMap(([key, value]) => {
      const option = baseFieldParameters.find((parameter) => parameter.value === value);
      if (!activeFieldKeys.has(key) || !option || used.has(option.value)) return [];
      used.add(option.value);
      return [[key, option.value]];
    }));
  } catch {
    return {};
  }
}

export function writeBaseFieldParameter(key: string, value: BaseFieldParameter | null) {
  const current = readBaseFieldParameters();
  if (!activeFieldKeys.has(key)) throw new RangeError('Это поле недоступно для назначения');
  if (value && Object.entries(current).some(([fieldKey, assigned]) => fieldKey !== key && assigned === value)) {
    throw new RangeError('Этот базовый параметр уже назначен другому полю');
  }
  if (value === null) delete current[key];
  else current[key] = value;
  localStorage.setItem(baseFieldParametersKey, JSON.stringify(current));
  return current;
}

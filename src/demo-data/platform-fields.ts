import { createDemoFields, type ProgramField } from './fields';
import { demoPrograms, type Program } from './programs';

export const baseFieldParameters = [
  { value: 'last-name', label: 'Фамилия' },
  { value: 'first-name', label: 'Имя' },
  { value: 'middle-name', label: 'Отчество' },
  { value: 'phone', label: 'Номер телефона' },
] as const;

export type BaseFieldParameter = typeof baseFieldParameters[number]['value'];

export const platformFieldPrograms = demoPrograms.filter(({ archived }) => !archived);

function collectPlatformFields() {
  const fields = new Map<string, ProgramField>();
  const programs = new Map<string, Program[]>();
  for (const program of platformFieldPrograms) {
    for (const field of createDemoFields(program.id)) {
      const current = fields.get(field.key);
      if (!current || (current.status === 'Удаленное' && field.status !== 'Удаленное')
        || (current.status === field.status && field.updatedAt > current.updatedAt)) {
        fields.set(field.key, { ...field, id: field.key });
      }
      if (field.status !== 'Удаленное') {
        const members = programs.get(field.key);
        if (members) members.push(program);
        else programs.set(field.key, [program]);
      }
    }
  }
  return { fields: [...fields.values()], programs };
}

export const platformFieldCatalog = collectPlatformFields();

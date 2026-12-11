import {
  CARD_SECTION_NAME_MAX, resolveCardField,
  type CardAnswer, type CardLibraryField, type CardRule, type CardSection, type CardTemplate,
} from '../demo-data/card-sections';

export type CardLibrary = ReadonlyMap<string, CardLibraryField>;
export type CardValues = Record<string, unknown>;
export type CardTarget = { sectionId: string; position?: number };

export function sectionNameError(name: string, sections: CardSection[], currentId?: string) {
  if ([...name.trim()].length > CARD_SECTION_NAME_MAX) return 'Название должно быть не длиннее 150 символов';
  if (name.trim() && sections.some((section) => (
    section.id !== currentId && section.name.trim().toLocaleLowerCase('ru') === name.trim().toLocaleLowerCase('ru')
  ))) return 'Раздел с таким названием уже есть';
}

export function availableCardStages(sections: CardSection[], library: CardLibrary) {
  return [...new Set(sections.flatMap(({ fields }) => fields.flatMap((field) => resolveCardField(field, library).stages)))];
}

export function trimCardStages(template: CardTemplate, library: CardLibrary): CardTemplate {
  const stages = new Set(availableCardStages(template.sections, library));
  return { ...template, visibleStages: template.visibleStages.filter((stage) => stages.has(stage)) };
}

function indexFields(sections: CardSection[]) {
  return new Map(sections.flatMap((section) => section.fields.map((field) => [field.catalogId, { section, field }] as const)));
}

export function cardAnswer(value: unknown): CardAnswer | undefined {
  if (value === true || value === 'yes' || value === 'true') return 'yes';
  if (value === false || value === 'no' || value === 'false') return 'no';
}

export function visibleCardSections(template: CardTemplate, library: CardLibrary, values: CardValues) {
  const fields = indexFields(template.sections);
  const visible = new Map<string, boolean>();

  function ruleMatches(rule: CardRule | undefined) {
    if (!rule) return true;
    const source = fields.get(rule.source);
    if (!source || resolveCardField(source.field, library).type !== 'boolean') return false;
    const answer = cardAnswer(values[rule.source]);
    return Boolean(answer && rule.answers.includes(answer) && fieldVisible(rule.source));
  }

  function fieldVisible(guid: string): boolean {
    const cached = visible.get(guid);
    if (cached !== undefined) return cached;
    const entry = fields.get(guid);
    if (!entry || entry.section.hidden || entry.field.hidden) return false;
    visible.set(guid, false);
    const definition = resolveCardField(entry.field, library, 'visible');
    if (entry.field.recordLayout?.length && definition.type === 'list' && definition.itemFields?.length === 0) return false;
    const matches = definition.stages.some((stage) => template.visibleStages.includes(stage))
      && ruleMatches(entry.section.rule) && ruleMatches(entry.field.rule);
    visible.set(guid, matches);
    return matches;
  }

  return template.sections.map((section) => ({
    ...section, fields: section.fields.filter(({ catalogId }) => fieldVisible(catalogId)),
  })).filter(({ fields }) => fields.length > 0);
}

function dependsOn(fields: ReturnType<typeof indexFields>, start: string, blocked: Set<string>, visited = new Set<string>()): boolean {
  if (blocked.has(start)) return true;
  if (visited.has(start)) return false;
  visited.add(start);
  const entry = fields.get(start);
  return [entry?.section.rule, entry?.field.rule].some((rule) => rule && dependsOn(fields, rule.source, blocked, visited));
}

export function cardRuleSources(sections: CardSection[], target: CardTarget, library: CardLibrary) {
  const fields = indexFields(sections);
  const blocked = new Set(sections.find(({ id }) => id === target.sectionId)?.fields
    .filter(({ position }) => target.position === undefined || position === target.position)
    .map(({ catalogId }) => catalogId));
  return [...fields.values()].map(({ field }) => resolveCardField(field, library))
    .filter(({ id, type }) => type === 'boolean' && !dependsOn(fields, id, blocked));
}

export function nextFirstColumnPosition(section: CardSection) {
  return Math.max(-2, ...section.fields.filter(({ position }) => position % 2 === 0).map(({ position }) => position)) + 2;
}

export function moveCardField(sections: CardSection[], from: Required<CardTarget>, to: Required<CardTarget>, placeInColumn = false) {
  const source = sections.find(({ id }) => id === from.sectionId);
  const destination = sections.find(({ id }) => id === to.sectionId);
  const field = source?.fields.find(({ position }) => position === from.position);
  if (!field || source?.repeatable || !destination || destination.repeatable
    || destination.fields.some(({ position }) => position === to.position)) return {};
  if (source !== destination && destination.rule
    && dependsOn(indexFields(sections), destination.rule.source, new Set([field.catalogId]))) {
    return { error: `Поле используется в условии показа раздела «${destination.name}»` };
  }
  return {
    sections: sections.map((section) => {
      let fields = section.fields;
      if (section === source) fields = fields.filter((entry) => entry !== field);
      if (section === destination) {
        fields = [...fields, { ...field, position: to.position, fullWidth: placeInColumn ? undefined : field.fullWidth }];
      }
      return fields === section.fields ? section : { ...section, fields };
    }),
  };
}

export function activeCardCorrections(fields: string[], sections: CardSection[]) {
  const visible = new Set(sections.flatMap((section) => section.fields.map(({ catalogId }) => catalogId)));
  return fields.filter((id) => visible.has(id));
}

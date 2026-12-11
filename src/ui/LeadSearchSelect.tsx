import { Button, SearchAutocomplete, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronRight } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { loadPresetListPage, presetPageSize } from '../scenario/lead-preset-pagination';

export function usePresetListPage() {
  const [query, setSearch] = useState('');
  const [limit, setLimit] = useState(presetPageSize);
  const [failed, setFailed] = useState(false);
  const nextRequest = useRef(0);
  const pending = useRef(false);

  function search(value: string) {
    nextRequest.current++;
    pending.current = false;
    setSearch(value);
    setLimit(presetPageSize);
    setFailed(false);
  }

  async function more<T>(items: readonly T[]) {
    if (pending.current || limit >= items.length) return;
    const request = ++nextRequest.current;
    pending.current = true;
    setFailed(false);
    try {
      const page = await loadPresetListPage(items, limit);
      if (request === nextRequest.current) setLimit(limit + page.length);
    } catch {
      if (request === nextRequest.current) setFailed(true);
    } finally {
      if (request === nextRequest.current) pending.current = false;
    }
  }

  return { query, limit, failed, search, more };
}

export function PresetListRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="preset-list-retry" role="status">
      <span>Не удалось загрузить список</span>
      <Button size="xs" type="flat" color="brand" onClick={onRetry}>Повторить</Button>
    </div>
  );
}

type SearchOption<Value extends string> = {
  value: Value;
  label: string;
  menuLabel?: string;
  group?: { id: string; label: string };
};

type SearchGroup<Value extends string> = {
  id: string;
  label: string;
  options: SearchOption<Value>[];
};

function groupSearchOptions<Value extends string>(options: SearchOption<Value>[]) {
  const entries: (SearchOption<Value> | SearchGroup<Value>)[] = [];
  const groups = new Map<string, SearchGroup<Value>>();
  for (const option of options) {
    if (!option.group) {
      entries.push(option);
      continue;
    }

    let group = groups.get(option.group.id);
    if (!group) {
      group = { ...option.group, options: [] };
      groups.set(group.id, group);
      entries.push(group);
    }
    group.options.push(option);
  }
  return entries;
}

type LeadSearchSelectProps<Value extends string> = {
  label: string;
  searchLabel: string;
  emptyMessage: string;
  options: readonly SearchOption<Value>[];
  value: Value | null;
  hintError?: string;
  disabled?: boolean;
  required?: boolean;
  onValueChange: (value: Value | null) => void;
};

export function normalizeSearch(value: string) {
  return value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

export function LeadSearchSelect<Value extends string>({
  label,
  searchLabel,
  emptyMessage,
  options,
  value,
  hintError,
  disabled,
  required,
  onValueChange,
}: LeadSearchSelectProps<Value>) {
  const listId = useId();
  const page = usePresetListPage();
  const [expansion, setExpansion] = useState<Record<string, boolean>>({});
  const search = normalizeSearch(page.query).replaceAll(/\s*→\s*/g, ' ');
  const matches = options.filter(({ label, menuLabel }) => (
    normalizeSearch(label).replaceAll(/\s*→\s*/g, ' ').includes(search)
    || (menuLabel && normalizeSearch(menuLabel).includes(search))
  ));
  const visible = groupSearchOptions(matches);
  const selectedLabel = options.find((option) => option.value === value)?.label;

  function changeSearch(query: string) {
    page.search(query);
    setExpansion({});
  }

  function renderOption(option: SearchOption<Value>) {
    return <SelectItem key={option.value} value={option.value}>{option.menuLabel ?? option.label}</SelectItem>;
  }

  return (
    <Select
      size="md"
      label={label}
      required={required}
      options={[...options]}
      value={value}
      onValueChange={onValueChange}
      onOpenChange={(open) => { if (!open) changeSearch(''); }}
      hintError={hintError}
      disabled={disabled}
      clearable={false}
    >
      <SelectTrigger size="md" error={Boolean(hintError)} title={selectedLabel}>
        <SelectValue placeholder="Выбрать из списка">
          {selectedLabel}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="lead-search-select-popover" sideOffset={8} maxHeight={274} onScrollEnd={!page.failed && page.limit < visible.length ? () => { void page.more(visible); } : undefined}>
        <div className="lead-search-select-search">
          <SearchAutocomplete aria-label={searchLabel} placeholder="Поиск" value={page.query} onValueChange={changeSearch} />
        </div>
        <div className="lead-search-select-list">
          {visible.slice(0, page.limit).map((entry) => {
            if ('value' in entry) return renderOption(entry);
            const expanded = expansion[entry.id] ?? (Boolean(search) || entry.options.some((option) => option.value === value));
            const childrenId = `${listId}-${encodeURIComponent(entry.id)}`;
            return (
              <div key={entry.id} className="lead-search-select-group">
                <button type="button" className="lead-search-select-group-toggle" aria-expanded={expanded} aria-controls={childrenId}
                  onClick={() => setExpansion((current) => ({ ...current, [entry.id]: !expanded }))}>
                  <ChevronRight size={16} aria-hidden="true" />
                  <span>{entry.label}</span>
                </button>
                <div id={childrenId} className="lead-search-select-children" role="group" aria-label={entry.label} hidden={!expanded}>
                  {expanded && entry.options.map(renderOption)}
                </div>
              </div>
            );
          })}
          {!visible.length && <p>{emptyMessage}</p>}
          {page.failed && <PresetListRetry onRetry={() => { void page.more(visible); }} />}
        </div>
      </SelectContent>
    </Select>
  );
}

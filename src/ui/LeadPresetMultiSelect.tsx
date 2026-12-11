import { CheckBox, MultiTag, Popover, SearchAutocomplete } from '@games-alabuga/ui-kit-dev-redesign';
import { useId } from 'react';
import { normalizeSearch, PresetListRetry, usePresetListPage } from './LeadSearchSelect';

type PresetMultiSelectProps<Value extends string> = {
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value[];
  error?: string;
  disabled?: boolean;
  required?: boolean;
  onChange: (next: Value[]) => void;
};

function PresetMultiSelectOptions<Value extends string>({ label, options, value, disabled, onChange }: PresetMultiSelectProps<Value>) {
  const fieldId = useId();
  const page = usePresetListPage();
  const query = normalizeSearch(page.query);
  const matches = options.filter((option) => normalizeSearch(option.label).includes(query));

  return (
    <div role="group" aria-label={label} className="lead-preset-multi-options">
      <SearchAutocomplete aria-label={`Поиск · ${label}`} placeholder="Поиск" value={page.query} onValueChange={page.search} />
      <Popover.ScrollArea maxHeight={218} showScrollbar className="w-full"
        onScrollEnd={!page.failed && page.limit < matches.length ? () => { void page.more(matches); } : undefined}>
        {matches.slice(0, page.limit).map((option) => {
          const id = `${fieldId}-${encodeURIComponent(option.value)}`;
          const checked = value.includes(option.value);
          return (
            <div key={option.value} className="lead-preset-multi-option">
              <CheckBox id={id} size="xs" checked={checked} disabled={disabled}
                onChange={() => onChange(checked ? value.filter((entry) => entry !== option.value) : [...value, option.value])} />
              <label htmlFor={id}>{option.label}</label>
            </div>
          );
        })}
        {!matches.length && <p className="lead-preset-columns-empty">Ничего не найдено</p>}
        {page.failed && <PresetListRetry onRetry={() => { void page.more(matches); }} />}
      </Popover.ScrollArea>
    </div>
  );
}

export function LeadPresetMultiSelect<Value extends string>(props: PresetMultiSelectProps<Value>) {
  const { label, options, value, error, disabled, required, onChange } = props;
  return (
    <div onKeyDown={(event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (event.key === 'Escape' && (event.defaultPrevented || !event.currentTarget.contains(target)
        || target.getAttribute('aria-expanded') === 'true')) {
        event.stopPropagation();
      }
      if ((event.key === 'Enter' || event.key === ' ') && target.classList.contains('lead-preset-multi-trigger')) {
        event.preventDefault();
        if (!event.repeat) target.click();
      }
    }} onClickCapture={(event) => {
      if (disabled || event.currentTarget.closest('fieldset:disabled')) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
      <MultiTag<Value> size="md" label={label} placeholder="Выбрать из списка" options={[...options]} value={value}
        disabled={disabled} required={required} error={Boolean(error)} hintError={error} clearable={false}
        triggerClassName="lead-preset-multi-trigger" maxHeight="available" onChange={onChange}>
        <PresetMultiSelectOptions {...props} />
      </MultiTag>
    </div>
  );
}

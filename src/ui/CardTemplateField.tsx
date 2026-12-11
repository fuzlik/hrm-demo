import {
  Button, Card, CheckBox, DatePicker, FieldHint, FieldLabel, FileTilePreview, Input, InputPhone,
  Radio, Select, TextArea, TimePicker, Uploader,
} from '@games-alabuga/ui-kit-dev-redesign';
import { X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { isValidPhoneNumber } from 'libphonenumber-js';
import type { CardLibraryField } from '../demo-data/card-sections';
import type { SchemaField } from '../demo-data/fields';
import { cardAnswer } from '../scenario/card-template';

type FieldDefinition = SchemaField | CardLibraryField;
type FileEntry = File | string | { name: string; size?: number };
export const defaultCardFileExtensions = ['jpeg', 'jpg', 'png', 'pdf', 'webp'];
const addresses = [
  'Казань, ул. Баумана, 1', 'Казань, ул. Пушкина, 4', 'Набережные Челны, просп. Мира, 12',
  'Елабуга, ул. Ленина, 8', 'Елабуга, ул. Казанская, 7', 'Москва, ул. Тверская, 10',
];
const sizeFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const yesNo = [{ value: 'yes', label: 'Да' }, { value: 'no', label: 'Нет' }];
const textValue = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown) => Array.isArray(value) ? value.filter(isRecord) : [];
const filesOf = (value: unknown): FileEntry[] => (Array.isArray(value) ? value : [value])
  .filter((entry) => typeof entry === 'string' && entry !== '' || isRecord(entry) && typeof entry.name === 'string') as FileEntry[];

function maskedDigits(value: string, mask?: string) {
  if (!mask || !mask.includes('X') || !value) return value;
  let index = 0;
  let result = '';
  for (const character of mask) {
    if (index >= value.length) break;
    result += character === 'X' ? value[index++] : character;
  }
  return result;
}

function formattedFileSize(size: number) {
  if (size < 1024) return `${size} Б`;
  return size >= 1024 ** 2 ? `${sizeFormat.format(size / 1024 ** 2)} МБ` : `${sizeFormat.format(size / 1024)} КБ`;
}

function Attachment({ file, remove }: { file: FileEntry; remove?: () => void }) {
  if (file instanceof File) return <FileTilePreview file={file} disabled={!remove} onRemove={() => remove?.()} />;
  const name = typeof file === 'string' ? file : file.name;
  return <Card variant="secondary" size="xs" title={<span title={name}>{name}</span>}
    subtitle={typeof file !== 'string' && typeof file.size === 'number' ? formattedFileSize(file.size) : undefined}
    actionSlot={remove && <Button size="xs" type="ghost" color="inverse" iconOnly={X}
      aria-label={`Убрать файл «${name}»`} onClick={remove} />} />;
}

function CardUpload({ field, id, error, value, onChange }: {
  field: FieldDefinition; id: string; error?: string; value: unknown; onChange?: (value: unknown) => void;
}) {
  const [uploadError, setUploadError] = useState('');
  const [dragging, setDragging] = useState(false);
  const files = filesOf(value);
  const limit = field.maxFiles ?? 1;
  const sizeLimit = field.maxSizeMB ?? 5;
  const extensions = field.accept ?? defaultCardFileExtensions;
  const message = uploadError || error;

  function add(incoming: FileList) {
    const next = [...incoming];
    if (!next.length || !onChange) return;
    if (next.length + files.length > limit) {
      setUploadError(`Можно прикрепить файлов: ${limit}`);
      return;
    }
    const invalid = next.find((file) => !extensions.includes(file.name.split('.').at(-1)?.toLowerCase() ?? '')
      || file.size === 0 || file.size > sizeLimit * 1024 ** 2);
    if (invalid) {
      setUploadError(`Не удалось загрузить «${invalid.name}». Допустимые форматы: ${extensions.join(', ')}. Размер файла до ${sizeLimit} МБ.`);
      return;
    }
    setUploadError('');
    onChange([...files, ...next]);
  }

  return (
    <>
      {files.length < limit && (
        <Uploader className="cards-upload-control" disabled={!onChange}
          error={Boolean(message)} isDragActive={Boolean(onChange && dragging)}
          multiple={limit > 1} accept={extensions.map((extension) => `.${extension}`).join(',')}
          textSelect="Выберите файл" textDrag="или перетащите его сюда"
          placeholder={`До ${sizeLimit} МБ. Форматы: ${extensions.join(', ').toUpperCase()}`}
          inputRef={(input) => {
            if (!input) return;
            input.id = id;
            input.setAttribute('aria-required', String(field.required !== false));
            input.setAttribute('aria-invalid', String(Boolean(message)));
            if (message) input.setAttribute('aria-describedby', `${id}-upload-error`);
            else input.removeAttribute('aria-describedby');
          }}
          onDragOver={(event) => setDragging(event.dataTransfer.types.includes('Files'))}
          onDragLeave={(event) => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
          }}
          onDrop={(event) => {
            setDragging(false);
            add(event.dataTransfer.files);
          }}
          onInputChange={(event) => {
            if (event.target.files) add(event.target.files);
            event.target.value = '';
          }} />
      )}
      {files.length > 0 && <ul className="cards-attachments">
        {files.map((file, index) => <li key={index}><Attachment file={file} remove={onChange ? () => {
          setUploadError('');
          onChange(files.filter((_, position) => position !== index));
        } : undefined} /></li>)}
      </ul>}
      {message && <div role="alert"><FieldHint size="sm" error id={`${id}-upload-error`}>{message}</FieldHint></div>}
    </>
  );
}

const recordIds = new WeakMap<object, string>();
function recordId(record: Record<string, unknown>) {
  if (typeof record.$id === 'string') return record.$id;
  let id = recordIds.get(record);
  if (!id) {
    id = crypto.randomUUID();
    recordIds.set(record, id);
  }
  return id;
}

function RepeatingField({ field, value, onChange, canAddRecords, compact, showAllErrors }: {
  field: FieldDefinition; value: unknown; onChange?: (value: unknown) => void; canAddRecords: boolean; compact: boolean;
  showAllErrors: boolean;
}) {
  const records = recordsOf(value);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  return (
    <div className="cards-records">
      {!canAddRecords && records.length === 0 && <FieldHint size="sm">Нет записей</FieldHint>}
      {records.map((record, index) => (
        <fieldset className="cards-record" key={recordId(record)}>
          <legend>Запись {index + 1}</legend>
          {field.itemFields?.map((item) => {
            const key = `${recordId(record)}:${item.id}`;
            return <div key={item.id} onBlur={(event) => {
              if (!onChange || event.currentTarget.contains(event.relatedTarget)) return;
              setTouched((current) => current[key] ? current : { ...current, [key]: true });
            }}>
              <CardTemplateField field={item} value={record[item.id]} compact={compact} canAddRecords={canAddRecords}
                showAllErrors={showAllErrors} error={showAllErrors || touched[key] ? validateCardField(item, record[item.id]) : undefined}
                onChange={onChange ? (next) => (
                  onChange(records.map((entry) => entry === record ? { ...entry, $id: recordId(record), [item.id]: next } : entry))
                ) : undefined} />
            </div>;
          })}
          {onChange && <Button size="xs" type="flat" color="inverse" onClick={() => (
            onChange(records.filter((entry) => entry !== record))
          )}>Удалить запись</Button>}
        </fieldset>
      ))}
      {canAddRecords && <Button size="xs" type="flat" color="brand" disabled={!onChange || records.length >= (field.maxItems ?? Infinity)}
        onClick={() => onChange?.([...records, { $id: crypto.randomUUID() }])}>Добавить запись</Button>}
    </div>
  );
}

function choiceValue(value: unknown, options: { value: unknown }[]) {
  return options.findIndex((option) => option.value === value || value != null && String(option.value) === String(value));
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function numericLimit(value: number | string | undefined) {
  if (value === 'currentYear') return new Date().getFullYear();
  if (value === 'today') return dateKey(new Date());
  return value;
}

function outsideDateLimits(date: string, min?: string | number, max?: string | number) {
  return (typeof min === 'string' && date < min.slice(0, 10))
    || (typeof max === 'string' && date > max.slice(0, 10));
}

function fieldText(field: FieldDefinition, value: unknown) {
  if (field.type === 'address' && isRecord(value)) return textValue(value.label ?? value.displayText ?? value.value);
  const text = textValue(value);
  if (field.type === 'datetime') return text.replace(' ', 'T').slice(0, 16);
  if (field.type === 'date') return text.slice(0, 10);
  return text;
}

function dateInputValue(value: string) {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return date ? `${date[3]}.${date[2]}.${date[1]}` : value;
}

function storedDate(value = '') {
  const date = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  return date ? `${date[3]}-${date[2]}-${date[1]}` : value;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateCardField(field: FieldDefinition, value: unknown): string | undefined {
  if (field.type === 'sim') return;
  const text = fieldText(field, value);
  const missing = field.type === 'boolean' ? cardAnswer(value) === undefined
    : field.type === 'checkbox' ? value !== true && value !== 'true'
      : field.type === 'file' ? !filesOf(value).length
        : field.type === 'list' ? !recordsOf(value).length
          : field.type === 'multiselect' ? !Array.isArray(value) || !value.length
            : value == null || typeof value === 'string' && !text.trim();
  if (missing) {
    if (field.required === false) return;
    if (field.type === 'list') return 'Добавьте запись';
    if (field.type === 'file') return 'Прикрепите файл';
    return 'Обязательное поле';
  }
  if (field.type === 'list') {
    for (const [index, record] of recordsOf(value).entries()) {
      for (const item of field.itemFields ?? []) {
        const error = validateCardField(item, record[item.id]);
        if (error) return `Запись ${index + 1}, «${item.label}»: ${error}`;
      }
    }
  }
  if (field.type === 'phone' && !isValidPhoneNumber(text, 'RU')) return 'Введите корректный номер телефона';
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return 'Введите корректный email';
  if (field.type === 'url' && !URL.canParse(text)) return 'Введите корректную ссылку';
  if (field.type === 'address' && !addresses.includes(text) && !isRecord(value)) return 'Выберите адрес из подсказок';
  if (field.type === 'digits' && field.mask?.includes('X')
    && text.replace(/\D/g, '').length !== (field.mask.match(/X/g)?.length ?? 0)) return 'Введите номер полностью';
  if (field.type === 'number' || field.type === 'integer') {
    const number = Number(text);
    const min = numericLimit(field.min);
    const max = numericLimit(field.max);
    if (!Number.isFinite(number) || (field.type === 'integer' || field.mask?.includes('X')) && !Number.isInteger(number)
      || typeof min === 'number' && number < min || typeof max === 'number' && number > max) return 'Проверьте число';
  }
  if (field.type === 'date' || field.type === 'datetime') {
    const [date, time = ''] = text.split('T');
    const min = numericLimit(field.min);
    const max = numericLimit(field.max);
    if (!validDate(date) || outsideDateLimits(date, min, max)) return 'Проверьте дату';
    if (field.type === 'datetime' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'Укажите время';
    if (typeof min === 'string' && min.length > 10 && text < min
      || typeof max === 'string' && max.length > 10 && text > max) return 'Проверьте время';
  }
  if (field.minLength && text.length < field.minLength || field.maxLength && text.length > field.maxLength) return 'Проверьте длину значения';
  if (field.pattern && !new RegExp(field.pattern).test(text.replace(/^@/, ''))) return 'Проверьте формат значения';
}

export function CardTemplateField({
  field, value, onChange, actions, error, simulationStatus, compact = false, canAddRecords = false,
  hideListLabel = false, showAllErrors = false,
}: {
  field: FieldDefinition; value?: unknown; onChange?: (value: unknown) => void; actions?: ReactNode; error?: string; simulationStatus?: string;
  compact?: boolean; canAddRecords?: boolean; hideListLabel?: boolean; showAllErrors?: boolean;
}) {
  const id = useId();
  const hint = field.helperText?.trim();
  const text = fieldText(field, value);
  const required = field.type !== 'sim' && field.required !== false;
  const size = compact ? 'sm' : 'md';
  const disabled = !onChange;
  const props = { size, label: field.label, disabled, required, hint, error: Boolean(error), hintError: error } as const;
  const inputProps = { ...props, id, 'aria-label': field.label, 'aria-invalid': Boolean(error) } as const;
  const choices = field.type === 'radio' || field.type === 'multiselect' || field.type === 'boolean';
  const separateLabel = choices || field.type === 'file' || field.type === 'list';
  let input: ReactNode;

  switch (field.type) {
    case 'sim':
      input = <Input {...inputProps} value={simulationStatus ?? 'Прогресс симуляции'} disabled />;
      break;
    case 'file':
      input = <CardUpload field={field} id={id} error={error} value={value} onChange={onChange} />;
      break;
    case 'list':
      input = <RepeatingField field={field} value={value} onChange={onChange} canAddRecords={canAddRecords}
        compact={compact} showAllErrors={showAllErrors} />;
      break;
    case 'phone':
      input = <InputPhone {...inputProps} showFlagIsland defaultCountry="RU" clearable={false}
        value={text} placeholder={field.placeholder ?? 'Введите номер'} onValueChange={(next) => onChange?.(next ?? '')} />;
      break;
    case 'address':
    case 'select':
    case 'stage': {
      const address = field.type === 'address';
      const options = address ? [...new Set(text ? [...addresses, text] : addresses)].map((entry) => ({ value: entry, label: entry }))
        : field.options ?? [];
      const selected = choiceValue(address ? text : value, options);
      input = <Select {...props} value={selected < 0 ? null : selected} clearable
        placeholder={address ? 'Выберите адрес' : field.placeholder ?? 'Выберите значение'}
        options={options.map((option, index) => ({ value: index, label: option.label }))}
        onValueChange={(next) => onChange?.(next === null ? '' : options[next]?.value)} />;
      break;
    }
    case 'date':
    case 'datetime': {
      const hasTime = field.type === 'datetime';
      const [date, time = ''] = text.split('T');
      const min = numericLimit(field.min);
      const max = numericLimit(field.max);
      const setDateTime = (nextDate: string, nextTime: string) => {
        onChange?.(hasTime && nextTime ? `${nextDate}T${nextTime}` : nextDate);
      };
      const timeError = error === 'Укажите время' || error === 'Проверьте время';
      const datePicker = <DatePicker {...props} error={Boolean(error) && !timeError} hintError={timeError ? undefined : error}
        value={dateInputValue(date)} placeholder={field.placeholder}
        calendarProps={min || max ? { disabled: (day) => outsideDateLimits(dateKey(day), min, max) } : undefined}
        onChangeInput={(next) => setDateTime(storedDate(next), time)} />;
      input = hasTime ? <div className="cards-date-time">
        {datePicker}
        <TimePicker size={size} label="Время" required={required} disabled={disabled}
          error={timeError} hintError={timeError ? error : undefined} value={time} showSeconds={false} use24Hour
          format="HH:mm" onChangeValue={(next) => setDateTime(date, next ?? '')} />
      </div> : datePicker;
      break;
    }
    case 'boolean':
    case 'radio':
    case 'multiselect': {
      const multi = field.type === 'multiselect';
      const selected = multi && Array.isArray(value) ? value : [];
      const options = field.type === 'boolean' ? yesNo : field.options ?? [];
      const single = choiceValue(field.type === 'boolean' ? cardAnswer(value) : value, options);
      input = <div className="cards-choices" role={multi ? 'group' : 'radiogroup'} aria-label={field.label}
        aria-required={multi ? undefined : required} aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-group-hint` : undefined}>
        {options.map((option, index) => {
          const optionId = `${id}-${index}`;
          const active = selected.some((item) => choiceValue(item, options) === index);
          return <div key={index} className="cards-choice-control">
            {multi ? <CheckBox id={optionId} name={id} size={size} disabled={disabled}
              checked={active} onChange={({ target }) => onChange?.(target.checked
                ? [...selected, option.value] : selected.filter((item) => choiceValue(item, options) !== index))} />
              : <Radio id={optionId} name={id} size={size} disabled={disabled}
                checked={single === index} onChange={() => onChange?.(option.value)} />}
            <FieldLabel size={size} disabled={disabled} htmlFor={optionId}>{option.label}</FieldLabel>
          </div>;
        })}
      </div>;
      break;
    }
    case 'checkbox':
      input = <CheckBox {...inputProps} checked={value === true || value === 'true'}
        onChange={(event) => onChange?.(event.target.checked)} />;
      break;
    case 'text':
      if (field.multiline) {
        input = <TextArea {...inputProps} autoResize={compact} autoResizeMinHeight={compact ? 56 : undefined}
          clearable={false} placeholder={field.placeholder ?? 'Введите текст'}
          maxLength={field.maxLength} value={text} onChange={(event) => onChange?.(event.target.value)} />;
        break;
      }
      // The remaining text fields share the input below.
    default: {
      const digits = field.type === 'digits';
      const numeric = field.type === 'number' || field.type === 'integer';
      const integer = field.type === 'integer' || Boolean(numeric && field.mask?.includes('X'));
      const type = numeric ? 'number' : field.type === 'email' || field.type === 'url' ? field.type : 'text';
      const valueText = digits ? maskedDigits(text.replace(/\D/g, ''), field.mask) : text;
      const digitLimit = field.mask?.match(/X/g)?.length || field.maxLength;
      input = <Input {...inputProps} type={type} clearable={false}
        inputMode={digits ? 'numeric' : undefined} step={numeric ? integer ? 1 : 'any' : undefined}
        min={numericLimit(field.min)} max={numericLimit(field.max)} maxLength={digits ? undefined : field.maxLength}
        value={valueText} placeholder={field.placeholder ?? (digits ? 'Введите номер' : undefined)}
        onChange={({ target }) => onChange?.(digits ? target.value.replace(/\D/g, '').slice(0, digitLimit) : target.value)} />;
    }
  }

  if (!separateLabel) return <div className="cards-value-field">
    {actions ? <div className="profile-field-control">{input}{actions}</div> : input}
  </div>;
  const showLabel = field.type !== 'list' || !hideListLabel;
  const groupError = choices || (field.type === 'list' && recordsOf(value).length === 0) ? error : undefined;
  return (
    <div className="cards-value-field">
      {(showLabel || actions) && <div className="cards-value-heading">
        {showLabel && <FieldLabel size={size} required={required} disabled={disabled}
          htmlFor={field.type === 'file' ? id : undefined}>{field.label}</FieldLabel>}
        {actions}
      </div>}
      {input}
      {groupError && <div role="alert"><FieldHint id={`${id}-group-hint`} size={size} error>{groupError}</FieldHint></div>}
      {hint && !groupError && !(field.type === 'file' && error) && <FieldHint id={`${id}-group-hint`} size={size}>{hint}</FieldHint>}
    </div>
  );
}

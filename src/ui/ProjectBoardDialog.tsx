import { Button, Input, Modal, TextArea } from '@games-alabuga/ui-kit-dev-redesign';
import { useId, useState, type FormEvent } from 'react';
import { boardLink, type BoardNode, type BoardNodeContent, type BoardSectionOption } from '../scenario/project-board';

const addTitles = { note: 'Добавить заметку', link: 'Добавить ссылку', section: 'Добавить раздел HRM' };

export function ProjectBoardDialog({ kind, node, sections, onClose, onSave }: {
  kind: BoardNodeContent['kind'];
  node?: BoardNode;
  sections: BoardSectionOption[];
  onClose: () => void;
  onSave: (content: BoardNodeContent) => void;
}) {
  const formId = useId();
  const [title, setTitle] = useState(node?.title ?? '');
  const [text, setText] = useState(node?.kind === 'note' ? node.text : '');
  const [url, setUrl] = useState(node?.kind === 'link' ? node.url : '');
  const [sectionValue, setSectionValue] = useState(node?.kind === 'section' ? node.section : '');
  const [submitted, setSubmitted] = useState(false);
  const safeUrl = boardLink(url);
  const section = sections.find(({ value }) => value === sectionValue);
  const urlError = submitted && !safeUrl ? 'Укажите адрес, который начинается с https:// или http://' : undefined;
  const titleError = submitted && !title.trim() ? 'Укажите название' : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (kind === 'section') {
      if (section) onSave({ kind, title: title.trim() || section.label, section: section.value,
        caption: node?.kind === 'section' && node.section === section.value ? node.caption : undefined });
      return;
    }
    const name = title.trim();
    if (!name) return;
    if (kind === 'note') onSave({ kind, title: name, text: text.trim() });
    if (kind === 'link' && safeUrl) onSave({ kind, title: name, url: safeUrl });
  }

  return (
    <Modal open size="sm" title={node ? 'Редактировать карточку' : addTitles[kind]}
      onOpenChange={(open) => { if (!open) onClose(); }}
      bottomSlot={<div className="project-board-dialog-actions">
        <Button size="sm" color="inverse" type="flat" onClick={onClose}>Отмена</Button>
        <Button size="sm" color="brand" htmlType="submit" form={formId}>{node ? 'Сохранить' : 'Добавить'}</Button>
      </div>}>
      <form className="project-board-form" id={formId} noValidate onSubmit={submit}>
        {kind === 'section' ? (
          <label className="project-board-select">
            <span>Раздел программы</span>
            <select autoFocus required value={sectionValue} aria-invalid={submitted && !section}
              onChange={(event) => { setSectionValue(event.target.value); setTitle(''); }}>
              <option value="" disabled>Выберите раздел</option>
              {sections.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
            </select>
            {submitted && !section && <span role="alert">Выберите раздел</span>}
          </label>
        ) : (
          <Input autoFocus size="md" label="Название" aria-label="Название" required maxLength={100}
            value={title} aria-invalid={Boolean(titleError)} error={Boolean(titleError)} hintError={titleError}
            onChange={(event) => setTitle(event.target.value)} />
        )}
        {kind === 'section' && <Input size="md" label="Название карточки" aria-label="Название карточки" maxLength={100}
          value={title} placeholder={section?.label} onChange={(event) => setTitle(event.target.value)} />}
        {kind === 'note' && <TextArea size="md" label="Текст заметки" aria-label="Текст заметки" maxLength={2000}
          rows={4} value={text} onChange={(event) => setText(event.target.value)} />}
        {kind === 'link' && <Input size="md" label="Адрес ссылки" aria-label="Адрес ссылки" type="url" required maxLength={2048}
          placeholder="https://…" value={url} aria-invalid={Boolean(urlError)} error={Boolean(urlError)} hintError={urlError}
          onChange={(event) => setUrl(event.target.value)} />}
      </form>
    </Modal>
  );
}

export function ProjectConnectionDialog({ label, onClose, onSave }: {
  label: string;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState(label);
  const formId = useId();

  return (
    <Modal open size="sm" title="Подпись связи" onOpenChange={(open) => { if (!open) onClose(); }}
      bottomSlot={<div className="project-board-dialog-actions">
        <Button size="sm" color="inverse" type="flat" onClick={onClose}>Отмена</Button>
        <Button size="sm" color="brand" htmlType="submit" form={formId}>Сохранить</Button>
      </div>}>
      <form id={formId} className="project-board-form" onSubmit={(event) => { event.preventDefault(); onSave(value.trim()); }}>
        <Input autoFocus size="md" label="Подпись" aria-label="Подпись" value={value} maxLength={60}
          onChange={(event) => setValue(event.target.value)} />
      </form>
    </Modal>
  );
}

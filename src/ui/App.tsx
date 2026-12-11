import { AccordionBlock, Button, InputNumber } from '@games-alabuga/ui-kit-dev-redesign';
import { useState, type FormEvent } from 'react';
import { example } from '../demo-data/estimate';
import { calculateEstimate, type Estimate, type EstimateDraft, type EstimateErrors } from '../scenario/estimate';
import { clearEstimate, readEstimate, saveEstimate } from '../storage/estimate';

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
});

function restoreEstimate(): { estimate: Estimate | null; message: string } {
  try {
    return { estimate: readEstimate(), message: '' };
  } catch {
    return { estimate: null, message: 'Не удалось восстановить расчёт. Загружен исходный пример.' };
  }
}

export function App() {
  const [initial] = useState(restoreEstimate);
  const [draft, setDraft] = useState<EstimateDraft>(initial.estimate ?? example);
  const [estimate, setEstimate] = useState(initial.estimate);
  const [errors, setErrors] = useState<EstimateErrors>({});
  const [message, setMessage] = useState(initial.message);

  function updateField(field: keyof EstimateDraft, value: number | undefined) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setMessage('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const calculation = calculateEstimate(draft);
    if ('errors' in calculation) {
      setErrors(calculation.errors);
      return;
    }

    try {
      saveEstimate(calculation.estimate);
      setEstimate(calculation.estimate);
      setMessage('');
    } catch {
      setMessage('Не удалось сохранить расчёт. Проверьте настройки браузера и повторите.');
    }
  }

  function reset() {
    try {
      clearEstimate();
      setDraft(example);
      setEstimate(null);
      setErrors({});
      setMessage('');
    } catch {
      setMessage('Не удалось сбросить расчёт. Проверьте настройки браузера и повторите.');
    }
  }

  return (
    <div className="workspace">
      <header className="page-header">
        <h1>Расчёт стоимости</h1>
        <p>Укажите количество и цену за единицу, чтобы получить итоговую сумму.</p>
      </header>

      <div className="estimate-layout">
        <form className="panel parameters" onSubmit={submit} noValidate aria-labelledby="parameters-title">
          <h2 id="parameters-title">Параметры</h2>

          <div className="fields">
            <InputNumber
              label="Количество"
              aria-label="Количество"
              size="sm"
              value={draft.quantity}
              onChange={(value) => updateField('quantity', value)}
              error={Boolean(errors.quantity)}
              hintError={errors.quantity}
              aria-invalid={Boolean(errors.quantity)}
            />
            <InputNumber
              label="Цена за единицу, ₽"
              aria-label="Цена за единицу, ₽"
              size="sm"
              value={draft.unitPrice}
              onChange={(value) => updateField('unitPrice', value)}
              error={Boolean(errors.unitPrice)}
              hintError={errors.unitPrice}
              aria-invalid={Boolean(errors.unitPrice)}
            />
          </div>

          <div className="actions">
            <Button htmlType="submit" size="sm" color="brand">Рассчитать</Button>
            <Button htmlType="button" size="sm" type="ghost" color="generic" onClick={reset}>
              Начать заново
            </Button>
          </div>

          {message && <p className="message" role="alert">{message}</p>}
        </form>

        <section className="panel summary" aria-labelledby="summary-title">
          <h2 id="summary-title">Итоговая стоимость</h2>
          <div className="result" aria-live="polite" aria-atomic="true">
            <output className="total" aria-labelledby="summary-title">
              {estimate ? rubles.format(estimate.total) : '—'}
            </output>
            <p>{estimate ? 'Последний сохранённый расчёт' : 'Сумма появится после расчёта.'}</p>
          </div>

          {estimate && (
            <AccordionBlock title="Детали расчёта" size="xs">
              <dl className="breakdown">
                <div><dt>Количество</dt><dd>{estimate.quantity.toLocaleString('ru-RU')}</dd></div>
                <div><dt>Цена за единицу</dt><dd>{rubles.format(estimate.unitPrice)}</dd></div>
              </dl>
            </AccordionBlock>
          )}
        </section>
      </div>
    </div>
  );
}

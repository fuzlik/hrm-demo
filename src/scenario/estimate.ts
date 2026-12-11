export const MAX_QUANTITY = 10_000;
export const MAX_UNIT_PRICE = 1_000_000;

export type EstimateDraft = {
  quantity: number | undefined;
  unitPrice: number | undefined;
};

export type Estimate = {
  quantity: number;
  unitPrice: number;
  total: number;
};

export type EstimateErrors = Partial<Record<keyof EstimateDraft, string>>;

type Calculation = { estimate: Estimate } | { errors: EstimateErrors };

function isValidAmount(value: number | undefined, max: number): value is number {
  return value !== undefined && Number.isInteger(value) && value >= 1 && value <= max;
}

export function calculateEstimate({ quantity, unitPrice }: EstimateDraft): Calculation {
  const validQuantity = isValidAmount(quantity, MAX_QUANTITY);
  const validPrice = isValidAmount(unitPrice, MAX_UNIT_PRICE);

  if (validQuantity && validPrice) {
    return { estimate: { quantity, unitPrice, total: quantity * unitPrice } };
  }

  const errors: EstimateErrors = {};
  if (!validQuantity) errors.quantity = 'Введите целое число от 1 до 10 000.';
  if (!validPrice) errors.unitPrice = 'Введите сумму от 1 до 1 000 000 ₽.';
  return { errors };
}

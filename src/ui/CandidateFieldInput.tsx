import { Input, InputPhone, TextArea, type InputPhoneProps } from '@games-alabuga/ui-kit-dev-redesign';
import type { CandidateCreateField } from '../demo-data/candidate-create-fields';

type CandidateFieldInputProps = {
  field: CandidateCreateField;
  value?: string;
  error?: string;
  country?: InputPhoneProps['country'];
  onCountryChange?: InputPhoneProps['onCountryChange'];
  onValueChange?: (value: string) => void;
};

const autoComplete: Record<string, string> = {
  'full-name': 'name',
  'birth-date': 'bday',
  phone: 'tel',
  email: 'email',
  city: 'address-level2',
};

export function CandidateFieldInput({
  field,
  value = '',
  error,
  country,
  onCountryChange,
  onValueChange,
}: CandidateFieldInputProps) {
  const props = {
    size: 'md' as const,
    label: field.name,
    'aria-label': field.name,
    name: field.id,
    required: field.required,
    'aria-required': field.required,
    value,
    readOnly: !onValueChange,
    'aria-invalid': Boolean(error),
    error: Boolean(error),
    hintError: error,
  };

  if (field.id === 'phone') {
    return (
      <InputPhone
        {...props}
        className="create-candidate-phone"
        placeholder="Введите номер"
        autoComplete={autoComplete.phone}
        showFlagIsland
        defaultCountry="RU"
        country={country}
        onCountryChange={onCountryChange}
        onValueChange={onValueChange}
      />
    );
  }

  if (field.id === 'comment') {
    return <TextArea {...props} onChange={(event) => onValueChange?.(event.target.value)} />;
  }

  const type = field.id === 'birth-date' ? 'date' : field.id === 'email' ? 'email' : 'text';
  return (
    <Input
      {...props}
      type={type}
      labelActive={type === 'date' ? true : undefined}
      autoComplete={autoComplete[field.id] ?? 'off'}
      onChange={(event) => onValueChange?.(event.target.value)}
    />
  );
}

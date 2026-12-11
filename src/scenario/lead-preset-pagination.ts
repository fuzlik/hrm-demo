export const presetPageSize = 20;

export async function loadPresetListPage<T>(items: readonly T[], offset: number) {
  return items.slice(offset, offset + presetPageSize);
}

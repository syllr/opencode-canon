// Rule-strength normalization (adapted from DietrichGebert/ponytail, MIT).

export const DEFAULT_MODE = 'none';
export const RUNTIME_MODES = ['none', 'lean', 'grill'];
export const MODE_LABELS = { none: '无', lean: '精简', grill: '确认' };

export function normalizeMode(mode) {
  if (typeof mode !== 'string') return null;
  const normalized = mode.trim().toLowerCase();
  if (normalized === 'ultra') return 'grill';
  if (normalized === 'lite' || normalized === 'full') return 'lean';
  return RUNTIME_MODES.includes(normalized) ? normalized : null;
}

/**
 * profile.js
 *
 * Onboarding choices and their labels. Shared by the onboarding flow and the
 * screens that adapt to the answers.
 */

export const BUDGET_PRESETS = [800, 1250, 1800, 2400];

export const CYCLE_DAYS = [1, 5, 10, 15, 20, 25, 28];

export const STORE_OPTIONS = ['Lidl', 'Kaufland', 'Billa', 'Местен / квартален магазин'];

export const MUNICIPALITY_OPTIONS = ['Добрич', 'Балчик', 'Каварна', 'Генерал Тошево', 'Тервел'];

export const OPTIMIZE_OPTIONS = [
  { id: 'streaming', label: 'Стрийминг и дигитални абонаменти' },
  { id: 'mobile', label: 'Мобилен / интернет план' },
  { id: 'small', label: 'Чести дребни покупки / кафе / доставки' },
  { id: 'car', label: 'Пътувания с кола' },
];

export const SWAP_OPTIONS = [
  { id: 'always', label: 'Винаги при добра разлика' },
  { id: 'basics', label: 'Само за базови продукти' },
  { id: 'rarely', label: 'Рядко' },
];

export function optimizeLabel(id) {
  return OPTIMIZE_OPTIONS.find((option) => option.id === id)?.label || id;
}

export function swapLabel(id) {
  return SWAP_OPTIONS.find((option) => option.id === id)?.label || SWAP_OPTIONS[0].label;
}

/** Toggle an id inside a multi-select array. */
export function toggleValue(list = [], value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

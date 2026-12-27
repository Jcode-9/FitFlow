import { router } from 'expo-router';

type TemplateSelection = { id: number; name: string };
let pendingSelection: ((template: TemplateSelection) => void) | null = null;

export function openTemplatePicker(onSelect: (template: TemplateSelection) => void) {
  pendingSelection = onSelect;
  router.push('/template-picker');
}

export function getTemplateSelection() {
  return pendingSelection;
}

export function clearTemplateSelection(selection: typeof pendingSelection) {
  if (pendingSelection === selection) pendingSelection = null;
}

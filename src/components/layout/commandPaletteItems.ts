export type CommandActionId = 'create_tenant' | 'toggle_theme' | 'exit_impersonation';

export interface CommandPaletteItem {
  id: string;
  label: string;
  group: string;
  keywords?: string[];
  href?: string;
  actionId?: CommandActionId;
  shortcut?: string;
  icon?: any;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function filterCommandItems(items: CommandPaletteItem[], query: string): CommandPaletteItem[] {
  const q = normalizeText(query);
  if (!q) return items;
  return items.filter((item) => {
    const haystack = [item.label, item.group, ...(item.keywords || [])]
      .map(normalizeText)
      .join(' ');
    return haystack.includes(q);
  });
}

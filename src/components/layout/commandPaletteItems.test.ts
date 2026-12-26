import { describe, expect, it } from 'vitest';
import { CommandPaletteItem, filterCommandItems } from './commandPaletteItems';

const ITEMS: CommandPaletteItem[] = [
  { id: 'home', label: 'Inicio', group: 'Navegación', href: '/dashboard', keywords: ['dashboard', 'resumen'] },
  { id: 'crm', label: 'CRM / Pipeline', group: 'Vender', href: '/crm', keywords: ['leads', 'embudo'] },
  { id: 'quotes', label: 'Cotizaciones', group: 'Vender', href: '/cotizaciones', keywords: ['pdf', 'propuestas'] },
  { id: 'wa', label: 'Conversaciones', group: 'Atender', href: '/conversaciones', keywords: ['whatsapp', 'chat'] },
  { id: 'theme', label: 'Cambiar tema claro/oscuro', group: 'Acciones', actionId: 'toggle_theme', keywords: ['oscuro', 'claro'] },
];

describe('filterCommandItems', () => {
  it('devuelve todos los items cuando la búsqueda está vacía', () => {
    expect(filterCommandItems(ITEMS, '')).toHaveLength(ITEMS.length);
    expect(filterCommandItems(ITEMS, '   ')).toHaveLength(ITEMS.length);
  });

  it('filtra ignorando mayúsculas, minúsculas y tildes', () => {
    const res = filterCommandItems(ITEMS, 'NAVEGACION');
    expect(res.map((i) => i.id)).toEqual(['home']);
  });

  it('encuentra items por keywords', () => {
    expect(filterCommandItems(ITEMS, 'whatsapp').map((i) => i.id)).toEqual(['wa']);
    expect(filterCommandItems(ITEMS, 'embudo').map((i) => i.id)).toEqual(['crm']);
  });
});

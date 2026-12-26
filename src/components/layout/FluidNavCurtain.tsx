import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Plus, X } from 'lucide-react';
import type { CommandDeckItem, CommandDeckSection } from './CommandDeckPopup';
import { getModuleMeta, getPillarMeta } from './commandDeckMeta';
import {
  playHoverTickSound,
  playMenuCloseSound,
  playMenuOpenSound,
  playModuleLaunchSound,
  playPanelOpenSound,
} from '@/utils/uiSounds';

export interface FluidNavCurtainProps {
  openKey: string | null;
  sections: CommandDeckSection[];
  inicioHref: string;
  currentPath: string;
  isSuperAdmin?: boolean;
  onCreateTenant?: () => void;
  onSelectPillar: (key: string) => void;
  onLaunchModule: (href: string) => void;
  onClose: () => void;
}

export const FluidNavCurtain = ({
  openKey,
  sections,
  inicioHref,
  currentPath,
  isSuperAdmin,
  onCreateTenant,
  onSelectPillar,
  onLaunchModule,
  onClose,
}: FluidNavCurtainProps) => {
  const activeSection = openKey ? sections.find((s) => s.key === openKey) ?? null : null;
  const pillarMeta = activeSection ? getPillarMeta(activeSection.key) : getPillarMeta('');
  const [hoveredItem, setHoveredItem] = useState<CommandDeckItem | null>(null);

  useEffect(() => {
    if (!activeSection) {
      setHoveredItem(null);
      return;
    }
    const matching =
      activeSection.items.find(
        (i) => currentPath === i.href || currentPath.startsWith(`${i.href}/`),
      ) ?? activeSection.items[0] ?? null;
    setHoveredItem(matching);
  }, [activeSection?.key, currentPath]);

  useEffect(() => {
    if (!activeSection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        playMenuCloseSound();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, onClose]);

  const handleClose = () => {
    playMenuCloseSound();
    onClose();
  };

  const handleSwitchPillar = (key: string) => {
    if (key === openKey) return;
    playMenuOpenSound();
    onSelectPillar(key);
  };

  const handleLaunch = (href: string) => {
    playModuleLaunchSound();
    onLaunchModule(href);
    onClose();
  };

  const handleHover = (item: CommandDeckItem) => {
    if (hoveredItem?.href !== item.href) {
      playHoverTickSound();
      setHoveredItem(item);
    }
  };

  const isCompact = (activeSection?.items.length ?? 0) >= 6;
  const previewItem = hoveredItem ?? activeSection?.items[0] ?? null;
  const previewMeta = previewItem ? getModuleMeta(previewItem.href) : null;

  return (
    <AnimatePresence>
      {activeSection && (
        <motion.div
          key="fluid-nav-veil"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          onClick={handleClose}
          className="sf-editorial-veil fixed inset-0 z-[110] flex flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Navegación: ${activeSection.label}`}
        >
          {/* Barra superior fluida sin cajas */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl mx-auto px-5 sm:px-10 h-20 flex items-center justify-between gap-4 border-b sf-hairline shrink-0"
          >
            <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto scrollbar-hide py-1">
              <button
                type="button"
                onClick={() => handleLaunch(inicioHref)}
                className="sf-pill-btn shrink-0 px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-900/[0.04] dark:bg-white/[0.06]"
              >
                Inicio
              </button>

              <span className="h-4 w-px bg-slate-900/10 dark:bg-white/15 shrink-0" />

              <nav className="flex items-center gap-4 sm:gap-6">
                {sections.map((sec) => {
                  const isSelected = sec.key === activeSection.key;
                  const meta = getPillarMeta(sec.key);
                  return (
                    <button
                      key={sec.key}
                      type="button"
                      onClick={() => handleSwitchPillar(sec.key)}
                      className={`relative shrink-0 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {sec.label}
                      {isSelected && (
                        <motion.span
                          layoutId="fluidPillarUnderline"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full"
                          style={{
                            background: `linear-gradient(90deg, ${meta.accentFrom}, ${meta.accentTo})`,
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isSuperAdmin && onCreateTenant && (
                <button
                  type="button"
                  onClick={() => {
                    playPanelOpenSound();
                    onClose();
                    onCreateTenant();
                  }}
                  className="sf-pill-btn hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#1877F2] to-cyan-500 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nuevo negocio
                </button>
              )}
              <span className="hidden md:inline text-[11px] font-mono text-slate-400 dark:text-slate-500">
                ESC
              </span>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar menú"
                className="sf-orb-btn w-10 h-10 flex items-center justify-center text-slate-700 dark:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Escenario editorial abierto de 2 columnas — cero scroll en desktop */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-10 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center max-sm:overflow-y-auto"
          >
            {/* Columna izquierda: lista tipográfica numerada con hairlines */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="flex items-center gap-2.5 mb-4">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    background: `linear-gradient(135deg, ${pillarMeta.accentFrom}, ${pillarMeta.accentTo})`,
                    boxShadow: `0 0 12px ${pillarMeta.glowColor}`,
                  }}
                />
                <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">
                  {activeSection.label} · {pillarMeta.tagline}
                </span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSection.key}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="divide-y sf-hairline border-y sf-hairline"
                >
                  {activeSection.items.map((item, idx) => {
                    const modMeta = getModuleMeta(item.href);
                    const isCurrent =
                      currentPath === item.href || currentPath.startsWith(`${item.href}/`);
                    const isFocused = previewItem?.href === item.href;
                    const num = String(idx + 1).padStart(2, '0');
                    return (
                      <motion.button
                        key={item.href}
                        type="button"
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.22, delay: idx * 0.03 }}
                        onMouseEnter={() => handleHover(item)}
                        onFocus={() => handleHover(item)}
                        onClick={() => handleLaunch(item.href)}
                        className={`w-full flex items-center justify-between gap-4 text-left transition-all duration-200 group ${
                          isCompact ? 'py-2.5 sm:py-3' : 'py-3.5 sm:py-4'
                        } ${isFocused ? 'translate-x-2.5' : ''}`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span
                            className="font-mono text-xs font-bold tabular-nums shrink-0 transition-colors"
                            style={{ color: isFocused ? modMeta.accent : undefined }}
                          >
                            <span className={isFocused ? '' : 'text-slate-400 dark:text-slate-500'}>
                              {num}
                            </span>
                          </span>
                          <span
                            className={`font-display font-bold tracking-tight truncate transition-colors ${
                              isCompact
                                ? 'text-xl sm:text-2xl'
                                : 'text-2xl sm:text-3xl'
                            } ${
                              isFocused
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-300/80 group-hover:text-slate-900 dark:group-hover:text-white'
                            }`}
                          >
                            {item.name}
                          </span>
                          {isCurrent && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Activo
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`w-2 h-2 rounded-full transition-all duration-200 ${
                              isFocused ? 'scale-125 opacity-100' : 'scale-75 opacity-0'
                            }`}
                            style={{
                              backgroundColor: modMeta.accent,
                              boxShadow: `0 0 14px ${modMeta.accent}`,
                            }}
                          />
                          <ArrowRight
                            className={`w-4 h-4 transition-all duration-200 ${
                              isFocused
                                ? 'translate-x-0 opacity-100 text-slate-900 dark:text-white'
                                : '-translate-x-2 opacity-0 text-slate-400'
                            }`}
                          />
                        </div>
                      </motion.button>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Columna derecha: escultura tipográfica abierta sin caja */}
            <div className="hidden lg:flex lg:col-span-5 relative items-center justify-center min-h-[300px]">
              <AnimatePresence mode="wait">
                {previewItem && previewMeta && (
                  <motion.div
                    key={previewItem.href}
                    initial={{ opacity: 0, scale: 0.92, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -10 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="relative flex flex-col items-center text-center max-w-sm"
                  >
                    {/* Resplandor radial orgánico detrás del icono */}
                    <div
                      className="pointer-events-none absolute -top-12 w-56 h-56 rounded-full blur-3xl opacity-30 dark:opacity-35"
                      style={{ backgroundColor: previewMeta.accent }}
                      aria-hidden="true"
                    />

                    {/* Escultura orbital circular */}
                    <div className="relative w-24 h-24 mb-7 flex items-center justify-center">
                      <span
                        className="sf-orbital-spin absolute inset-0 rounded-full border border-dashed opacity-60"
                        style={{ borderColor: previewMeta.accent }}
                        aria-hidden="true"
                      />
                      <div
                        className="w-20 h-20 rounded-full flex items-center justify-center backdrop-blur-xl bg-white/75 dark:bg-white/[0.08] border border-white/90 dark:border-white/[0.18] shadow-xl"
                        style={{ boxShadow: `0 18px 42px -14px ${previewMeta.accent}70` }}
                      >
                        <previewItem.icon
                          className="w-9 h-9"
                          style={{ color: previewMeta.accent }}
                          strokeWidth={1.75}
                        />
                      </div>
                    </div>

                    {previewMeta.badge && (
                      <span
                        className="font-mono text-[10px] font-bold tracking-[0.2em] uppercase mb-2"
                        style={{ color: previewMeta.accent }}
                      >
                        {previewMeta.badge}
                      </span>
                    )}

                    <h3 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {previewItem.name}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {previewMeta.description}
                    </p>

                    <button
                      type="button"
                      onClick={() => handleLaunch(previewItem.href)}
                      className="sf-pill-btn mt-7 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white shadow-lg"
                      style={{
                        background: `linear-gradient(135deg, ${previewMeta.accent}, #1877F2)`,
                        boxShadow: `0 12px 28px -10px ${previewMeta.accent}90`,
                      }}
                    >
                      Entrar ahora
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

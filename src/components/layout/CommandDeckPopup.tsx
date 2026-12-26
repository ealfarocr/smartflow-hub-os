import { useEffect } from 'react';
import type { ElementType } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, X } from 'lucide-react';
import { getModuleMeta, getPillarMeta } from './commandDeckMeta';
import { playMenuCloseSound, playMenuOpenSound, playModuleLaunchSound } from '@/utils/uiSounds';

export interface CommandDeckItem {
  name: string;
  href: string;
  icon: ElementType;
}

export interface CommandDeckSection {
  key: string;
  label: string;
  icon: ElementType;
  items: CommandDeckItem[];
}

export interface CommandDeckPopupProps {
  openKey: string | null;
  sections: CommandDeckSection[];
  currentPath: string;
  onSelectPillar: (key: string) => void;
  onLaunchModule: (href: string) => void;
  onClose: () => void;
}

export const CommandDeckPopup = ({
  openKey,
  sections,
  currentPath,
  onSelectPillar,
  onLaunchModule,
  onClose,
}: CommandDeckPopupProps) => {
  const activeSection = openKey ? sections.find((s) => s.key === openKey) ?? null : null;
  const pillarMeta = activeSection ? getPillarMeta(activeSection.key) : getPillarMeta('');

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

  const useFourCols = (activeSection?.items.length ?? 0) >= 6;

  return (
    <AnimatePresence>
      {activeSection && (
        <motion.div
          key="command-deck-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={handleClose}
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-slate-900/18 dark:bg-black/38 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Panel de control: ${activeSection.label}`}
        >
          {/* Anillo radial expansivo de energía */}
          <motion.div
            key={`pulse-${activeSection.key}`}
            initial={{ scale: 0.45, opacity: 0.55 }}
            animate={{ scale: 1.4, opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            style={{
              borderColor: pillarMeta.accentTo,
              boxShadow: `0 0 80px ${pillarMeta.glowColor}`,
            }}
            className="pointer-events-none fixed w-[420px] h-[420px] rounded-full border-2"
            aria-hidden="true"
          />

          {/* Ventana de cristal transparente centrada — sin scroll en desktop */}
          <motion.div
            initial={{ opacity: 0, scale: 0.91, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="sf-hud-deck relative w-full max-w-4xl max-sm:max-h-[90vh] max-sm:overflow-y-auto rounded-3xl overflow-hidden flex flex-col"
          >
            {/* Scanline cyan superior */}
            <div className="sf-hud-scanline" aria-hidden="true" />

            {/* 4 corchetes luminosos HUD */}
            <span className="pointer-events-none absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t-2 border-l-2 border-[#1877F2]/40 dark:border-cyan-400/50 rounded-tl-md" aria-hidden="true" />
            <span className="pointer-events-none absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t-2 border-r-2 border-[#1877F2]/40 dark:border-cyan-400/50 rounded-tr-md" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b-2 border-l-2 border-[#1877F2]/40 dark:border-cyan-400/50 rounded-bl-md" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b-2 border-r-2 border-[#1877F2]/40 dark:border-cyan-400/50 rounded-br-md" aria-hidden="true" />

            {/* Header compacto de 1 sola fila */}
            <div className="relative px-5 py-3.5 border-b border-slate-900/[0.07] dark:border-white/[0.1] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                  <div
                    className="sf-orbital-spin absolute inset-0 rounded-full border border-dashed border-[#1877F2]/45 dark:border-cyan-300/55"
                    aria-hidden="true"
                  />
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-md"
                    style={{
                      background: `linear-gradient(135deg, ${pillarMeta.accentFrom}, ${pillarMeta.accentTo})`,
                    }}
                  >
                    <activeSection.icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate leading-tight">
                      {activeSection.label}
                    </h2>
                    <span className="font-mono text-[9px] font-bold tracking-[0.16em] px-1.5 py-0.5 rounded-full bg-[#1877F2]/12 text-[#1877F2] dark:bg-cyan-400/15 dark:text-cyan-300 border border-[#1877F2]/25 dark:border-cyan-400/30 shrink-0">
                      {pillarMeta.code}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate leading-snug">
                    {pillarMeta.tagline}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar panel de control"
                className="p-1.5 rounded-xl bg-white/60 hover:bg-white/90 dark:bg-white/[0.08] dark:hover:bg-white/[0.16] text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white border border-white/80 dark:border-white/[0.12] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Selector ultra-compacto de pilares */}
            <div className="px-5 py-2 border-b border-slate-900/[0.06] dark:border-white/[0.08] flex items-center gap-1.5 overflow-x-auto scrollbar-hide shrink-0">
              {sections.map((sec) => {
                const isSelected = sec.key === activeSection.key;
                const meta = getPillarMeta(sec.key);
                const SecIcon = sec.icon;
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => handleSwitchPillar(sec.key)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border ${
                      isSelected
                        ? 'text-white border-transparent shadow-sm'
                        : 'text-slate-700 dark:text-slate-200 border-white/70 dark:border-white/[0.1] bg-white/45 dark:bg-white/[0.05] hover:bg-white/75 dark:hover:bg-white/[0.12]'
                    }`}
                    style={
                      isSelected
                        ? {
                            background: `linear-gradient(135deg, ${meta.accentFrom}, ${meta.accentTo})`,
                          }
                        : undefined
                    }
                  >
                    <SecIcon className="w-3 h-3" />
                    <span>{sec.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Cuadrícula compacta sin scroll (4+3 para Hub Maestro) */}
            <div className="px-5 py-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeSection.key}
                  initial={{ opacity: 0, y: 10, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.99 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className={`grid grid-cols-2 sm:grid-cols-3 ${useFourCols ? 'lg:grid-cols-4 gap-2.5' : 'gap-3'}`}
                >
                  {activeSection.items.map((item, idx) => {
                    const modMeta = getModuleMeta(item.href);
                    const isActive =
                      currentPath === item.href || currentPath.startsWith(`${item.href}/`);
                    const ItemIcon = item.icon;
                    return (
                      <motion.button
                        key={item.href}
                        type="button"
                        initial={{ opacity: 0, y: 12, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          type: 'spring',
                          stiffness: 440,
                          damping: 30,
                          delay: idx * 0.03,
                        }}
                        onClick={() => handleLaunch(item.href)}
                        className={`sf-hud-tile group text-left rounded-2xl p-3.5 flex flex-col gap-2 focus:outline-none focus:ring-2 focus:ring-[#1877F2]/50 dark:focus:ring-cyan-400/60 ${
                          isActive
                            ? '!border-[#1877F2]/55 dark:!border-cyan-400/60 !bg-[#1877F2]/[0.12] dark:!bg-cyan-500/[0.14]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110"
                            style={{
                              backgroundColor: `${modMeta.accent}20`,
                              border: `1px solid ${modMeta.accent}45`,
                            }}
                          >
                            <ItemIcon className="w-4 h-4" style={{ color: modMeta.accent }} />
                          </div>
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              ACTIVO
                            </span>
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:text-[#1877F2] dark:group-hover:text-cyan-300 transition-all" />
                          )}
                        </div>

                        <div className="space-y-0.5 min-w-0">
                          <p className="font-display text-[13px] font-bold text-slate-900 dark:text-white group-hover:text-[#1877F2] dark:group-hover:text-cyan-200 transition-colors truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300/80 line-clamp-2">
                            {modMeta.description}
                          </p>
                        </div>
                      </motion.button>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Footer mínimo */}
            <div className="px-5 py-2 border-t border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 shrink-0">
              <span className="font-medium">SmartFlow OS</span>
              <span>ESC para cerrar</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

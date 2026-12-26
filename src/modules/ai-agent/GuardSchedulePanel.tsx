import { useState } from 'react';
import { Clock, CalendarOff, Plus, X, MoonStar } from 'lucide-react';
import { BusinessGuardSchedule, ScheduleDayKey } from '@/types';

const DAY_LABELS: Array<{ key: ScheduleDayKey; label: string }> = [
  { key: 'mon', label: 'Lunes' },
  { key: 'tue', label: 'Martes' },
  { key: 'wed', label: 'Miércoles' },
  { key: 'thu', label: 'Jueves' },
  { key: 'fri', label: 'Viernes' },
  { key: 'sat', label: 'Sábado' },
  { key: 'sun', label: 'Domingo' },
];

const TIMEZONES = [
  { value: 'America/Costa_Rica', label: 'Costa Rica (UTC-6)' },
  { value: 'America/Mexico_City', label: 'México CDMX (UTC-6)' },
  { value: 'America/Guatemala', label: 'Guatemala / El Salvador (UTC-6)' },
  { value: 'America/Panama', label: 'Panamá / Colombia / Perú (UTC-5)' },
  { value: 'America/New_York', label: 'EE.UU. Este (Miami / NY)' },
  { value: 'America/Los_Angeles', label: 'EE.UU. Pacífico' },
  { value: 'America/Argentina/Buenos_Aires', label: 'Argentina (UTC-3)' },
  { value: 'Europe/Madrid', label: 'España (Madrid)' },
];

export const DEFAULT_GUARD_SCHEDULE: BusinessGuardSchedule = {
  enabled: false,
  timeZone: 'America/Costa_Rica',
  autoTakeoverWhenNoAdvisors: true,
  afterHoursGoal: 'close_or_schedule',
  holidays: [],
  days: {
    mon: { enabled: true, open: '08:00', close: '18:00' },
    tue: { enabled: true, open: '08:00', close: '18:00' },
    wed: { enabled: true, open: '08:00', close: '18:00' },
    thu: { enabled: true, open: '08:00', close: '18:00' },
    fri: { enabled: true, open: '08:00', close: '18:00' },
    sat: { enabled: true, open: '08:00', close: '13:00' },
    sun: { enabled: false, open: '08:00', close: '12:00' },
  },
};

interface GuardSchedulePanelProps {
  schedule: BusinessGuardSchedule;
  onChange: (next: BusinessGuardSchedule) => void;
}

export const GuardSchedulePanel = ({ schedule, onChange }: GuardSchedulePanelProps) => {
  const [newHoliday, setNewHoliday] = useState('');

  const applyPreset = (preset: 'lv_sat' | 'lv' | 'weekend_only') => {
    const base = { ...DEFAULT_GUARD_SCHEDULE, ...schedule, enabled: true };
    if (preset === 'lv_sat') {
      onChange({
        ...base,
        days: {
          mon: { enabled: true, open: '08:00', close: '18:00' },
          tue: { enabled: true, open: '08:00', close: '18:00' },
          wed: { enabled: true, open: '08:00', close: '18:00' },
          thu: { enabled: true, open: '08:00', close: '18:00' },
          fri: { enabled: true, open: '08:00', close: '18:00' },
          sat: { enabled: true, open: '08:00', close: '13:00' },
          sun: { enabled: false, open: '08:00', close: '12:00' },
        },
      });
    } else if (preset === 'lv') {
      onChange({
        ...base,
        days: {
          mon: { enabled: true, open: '09:00', close: '17:00' },
          tue: { enabled: true, open: '09:00', close: '17:00' },
          wed: { enabled: true, open: '09:00', close: '17:00' },
          thu: { enabled: true, open: '09:00', close: '17:00' },
          fri: { enabled: true, open: '09:00', close: '17:00' },
          sat: { enabled: false, open: '09:00', close: '13:00' },
          sun: { enabled: false, open: '09:00', close: '12:00' },
        },
      });
    } else {
      onChange({
        ...base,
        days: {
          mon: { enabled: true, open: '08:00', close: '18:00' },
          tue: { enabled: true, open: '08:00', close: '18:00' },
          wed: { enabled: true, open: '08:00', close: '18:00' },
          thu: { enabled: true, open: '08:00', close: '18:00' },
          fri: { enabled: true, open: '08:00', close: '18:00' },
          sat: { enabled: false, open: '08:00', close: '13:00' },
          sun: { enabled: false, open: '08:00', close: '12:00' },
        },
      });
    }
  };

  const addHoliday = () => {
    const clean = newHoliday.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return;
    if (schedule.holidays.includes(clean)) {
      setNewHoliday('');
      return;
    }
    onChange({ ...schedule, holidays: [...schedule.holidays, clean].sort() });
    setNewHoliday('');
  };

  const removeHoliday = (date: string) => {
    onChange({ ...schedule, holidays: schedule.holidays.filter((h) => h !== date) });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600 shrink-0">
              <MoonStar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">Modo Guardia 24/7</h3>
              <p className="text-xs text-slate-500">El Agente IA toma el relevo automáticamente noches, sábados tarde, domingos y feriados.</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={schedule.enabled}
            onChange={(e) => onChange({ ...schedule, enabled: e.target.checked })}
            className="mt-1 w-6 h-6 rounded accent-[#1877F2] shrink-0 cursor-pointer"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => applyPreset('lv_sat')} className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-900 hover:bg-[#1877F2] hover:text-white transition-colors">
            L–V 8–6 + Sáb 8–1
          </button>
          <button type="button" onClick={() => applyPreset('lv')} className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-900 hover:bg-[#1877F2] hover:text-white transition-colors">
            L–V 9–5
          </button>
          <button type="button" onClick={() => applyPreset('weekend_only')} className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-900 hover:bg-[#1877F2] hover:text-white transition-colors">
            Sáb y Dom cerrado
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Horario en que atiende tu equipo humano</p>
          {DAY_LABELS.map(({ key, label }) => {
            const d = schedule.days[key] || { enabled: false, open: '08:00', close: '18:00' };
            return (
              <div key={key} className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50">
                <label className="flex items-center gap-2.5 min-w-[115px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.enabled}
                    onChange={(e) => onChange({
                      ...schedule,
                      days: { ...schedule.days, [key]: { ...d, enabled: e.target.checked } },
                    })}
                    className="w-4 h-4 rounded accent-[#1877F2]"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{label}</span>
                </label>
                {d.enabled ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={d.open}
                      onChange={(e) => onChange({
                        ...schedule,
                        days: { ...schedule.days, [key]: { ...d, open: e.target.value } },
                      })}
                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold"
                    />
                    <span className="text-xs text-slate-400">a</span>
                    <input
                      type="time"
                      value={d.close}
                      onChange={(e) => onChange({
                        ...schedule,
                        days: { ...schedule.days, [key]: { ...d, close: e.target.value } },
                      })}
                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold"
                    />
                  </div>
                ) : (
                  <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">Cerrado → Atiende IA</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-[#1877F2]" />
            <h3 className="font-black text-slate-900 dark:text-white text-base">Reglas de Relevo</h3>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-wider text-slate-400">Zona horaria</label>
            <select
              value={schedule.timeZone}
              onChange={(e) => onChange({ ...schedule, timeZone: e.target.value })}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold outline-none"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>{tz.label}</option>
              ))}
            </select>
          </div>

          <label className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Atender si nadie está en turno (“Trabajando”)</p>
              <p className="text-[11px] text-slate-500">Si tus asesores olvidan abrir turno, la IA no deja ningún cliente en visto.</p>
            </div>
            <input
              type="checkbox"
              checked={schedule.autoTakeoverWhenNoAdvisors !== false}
              onChange={(e) => onChange({ ...schedule, autoTakeoverWhenNoAdvisors: e.target.checked })}
              className="mt-0.5 w-4 h-4 rounded accent-[#1877F2] shrink-0"
            />
          </label>

          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-wider text-slate-400">Meta fuera de horario</label>
            <select
              value={schedule.afterHoursGoal || 'close_or_schedule'}
              onChange={(e) => onChange({
                ...schedule,
                afterHoursGoal: e.target.value === 'schedule_only' ? 'schedule_only' : 'close_or_schedule',
              })}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-bold outline-none"
            >
              <option value="close_or_schedule">Cerrar venta (link de pago) o agendar cita</option>
              <option value="schedule_only">Solo responder dudas y agendar para el día hábil</option>
            </select>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <CalendarOff className="w-5 h-5 text-rose-500" />
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">Días Feriados</h3>
              <p className="text-[11px] text-slate-400">Esos días el Agente IA atiende todo el día.</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={newHoliday}
              onChange={(e) => setNewHoliday(e.target.value)}
              className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold"
            />
            <button
              type="button"
              onClick={addHoliday}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-black hover:bg-blue-600"
            >
              <Plus className="w-3.5 h-3.5" /> Agregar
            </button>
          </div>

          {schedule.holidays.length === 0 ? (
            <p className="text-xs text-slate-400">Sin feriados agregados todavía.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {schedule.holidays.map((date) => (
                <span key={date} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 text-xs font-bold">
                  {date}
                  <button type="button" onClick={() => removeHoliday(date)} className="hover:text-rose-900">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

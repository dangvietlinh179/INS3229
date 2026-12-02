import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-2">
    <div className="space-y-1 max-w-2xl">
      <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
        {title}
      </h2>
      <p className="text-sm text-slate-500 leading-relaxed">{subtitle}</p>
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
    )}
  </div>
);

export interface SubTabOption<T extends string = string> {
  id: T;
  label: string;
  badge?: string | number;
}

export interface SubTabsProps<T extends string = string> {
  tabs: SubTabOption<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}

export function SubTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  ariaLabel = 'Section navigation',
}: SubTabsProps<T>): React.ReactElement {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto no-scrollbar pb-px max-w-full"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer rounded-t-lg flex items-center gap-2 ${
              isActive
                ? 'text-sky-700 font-semibold'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/70'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`text-[11px] font-mono px-1.5 py-0.5 rounded-full ${
                  isActive
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.badge}
              </span>
            )}
            {isActive && (
              <span className="absolute inset-x-2 bottom-0 h-0.5 bg-sky-600 rounded-full" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface KpiStatCardProps {
  label: string;
  value: string;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  detail?: string;
  highlight?: boolean;
}

export const KpiStatCard: React.FC<KpiStatCardProps> = ({
  label,
  value,
  delta,
  deltaTone = 'positive',
  detail,
  highlight = false,
}) => {
  const deltaClasses =
    deltaTone === 'positive'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : deltaTone === 'negative'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  return (
    <div
      className={`min-w-0 rounded-xl p-3.5 sm:p-4 border transition ${
        highlight
          ? 'bg-sky-50/50 border-sky-200'
          : 'bg-white border-slate-200/90'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-xs font-medium text-slate-500 truncate">{label}</span>
        {delta && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${deltaClasses}`}
          >
            {delta}
          </span>
        )}
      </div>
      <div className="text-lg sm:text-2xl font-bold font-mono tracking-tight text-slate-900 mt-1.5 truncate">
        {value}
      </div>
      {detail && (
        <div className="text-xs text-slate-500 mt-1 truncate">{detail}</div>
      )}
    </div>
  );
};

export interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-slate-900">{title}</span>
            {badge && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          )}
        </div>
        <span className="text-slate-400 shrink-0">
          {open ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>
      {open && (
        <div className="px-5 pb-5 pt-2 border-t border-slate-100">{children}</div>
      )}
    </div>
  );
};

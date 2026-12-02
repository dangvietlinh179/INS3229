import React, { useState } from 'react';
import { Calculator, Check, Copy, UserCheck, ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export interface FormulaCardProps {
  eqNumber: string;
  titleEn: string;
  titleVi: string;
  dimensionEn?: string;
  dimensionVi?: string;
  ownerName?: string;
  symbolicFormula: string;
  asIsStep: string;
  currentStep: string;
  asIsValue: string;
  currentValue: string;
  deltaText?: string;
  improved?: boolean;
  neutralDelta?: boolean;
  noteEn?: string;
  noteVi?: string;
  accent?: 'sky' | 'emerald' | 'amber' | 'indigo' | 'rose';
}

const ACCENT_MAP: Record<
  NonNullable<FormulaCardProps['accent']>,
  { border: string; badge: string; headerBg: string; resultText: string }
> = {
  sky: {
    border: 'border-sky-200 hover:border-sky-300',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    headerBg: 'bg-sky-50/70',
    resultText: 'text-sky-700',
  },
  emerald: {
    border: 'border-emerald-200 hover:border-emerald-300',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    headerBg: 'bg-emerald-50/70',
    resultText: 'text-emerald-700',
  },
  amber: {
    border: 'border-amber-200 hover:border-amber-300',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    headerBg: 'bg-amber-50/70',
    resultText: 'text-amber-700',
  },
  indigo: {
    border: 'border-indigo-200 hover:border-indigo-300',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    headerBg: 'bg-indigo-50/70',
    resultText: 'text-indigo-700',
  },
  rose: {
    border: 'border-rose-200 hover:border-rose-300',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    headerBg: 'bg-rose-50/70',
    resultText: 'text-rose-700',
  },
};

export const FormulaCard: React.FC<FormulaCardProps> = ({
  eqNumber,
  titleEn,
  titleVi,
  dimensionEn,
  dimensionVi,
  ownerName,
  symbolicFormula,
  asIsStep,
  currentStep,
  asIsValue,
  currentValue,
  deltaText,
  improved = true,
  neutralDelta = false,
  noteEn,
  noteVi,
  accent = 'sky',
}) => {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const style = ACCENT_MAP[accent];

  const handleCopy = () => {
    const text = `${eqNumber} ${t(titleEn, titleVi)}\nFormula: ${symbolicFormula}\nAs-Is: ${asIsStep} => ${asIsValue}\nScenario: ${currentStep} => ${currentValue}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div
      className={`rounded-xl bg-white border ${style.border} shadow-sm transition-all duration-150 flex flex-col justify-between overflow-hidden`}
    >
      <div>
        {/* Card Header */}
        <div
          className={`px-4 py-3 border-b border-slate-100 ${style.headerBg} flex flex-wrap items-center justify-between gap-2`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-semibold border ${style.badge}`}
            >
              <Calculator className="w-3.5 h-3.5" />
              {eqNumber}
            </span>
            <h4 className="font-semibold text-slate-900 text-sm sm:text-base truncate">
              {t(titleEn, titleVi)}
            </h4>
          </div>

          <div className="flex items-center gap-1.5">
            {dimensionEn && dimensionVi && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                {t(dimensionEn, dimensionVi)}
              </span>
            )}
            <button
              type="button"
              onClick={handleCopy}
              title={t('Copy calculation steps', 'Sao chép các bước tính')}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-white/80 border border-transparent hover:border-slate-200 transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {/* Symbolic Formula */}
          <div className="rounded-lg bg-slate-900 text-slate-100 px-3.5 py-2.5 font-mono text-xs sm:text-sm overflow-x-auto border border-slate-800">
            <div className="text-[10px] uppercase tracking-wider text-sky-400 mb-0.5 font-sans font-semibold">
              {t('Midterm Formula (Unchanged Definition)', 'Công thức Báo cáo Giữa kỳ (Giữ nguyên định nghĩa)')}
            </div>
            <div className="whitespace-nowrap">{symbolicFormula}</div>
          </div>

          {/* Step-by-Step Substitution */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {t('As-Is Baseline', 'Cơ sở Hiện trạng (As-Is)')}
                </span>
                <span className="font-mono text-xs font-bold text-slate-800">
                  {asIsValue}
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-600 leading-relaxed break-words">
                {asIsStep}
              </div>
            </div>

            <div className="rounded-lg bg-sky-50/50 border border-sky-200/80 p-2.5">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-800">
                  {t('Live Substitution', 'Thay số Trực tiếp')}
                </span>
                <span className={`font-mono text-xs font-bold ${style.resultText}`}>
                  {currentValue}
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-700 leading-relaxed break-words">
                {currentStep}
              </div>
            </div>
          </div>

          {/* Summary Delta Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-mono font-medium text-slate-600">{asIsValue}</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              <span className={`font-mono font-bold ${style.resultText}`}>{currentValue}</span>
            </div>

            {deltaText && (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                  neutralDelta
                    ? 'bg-slate-100 text-slate-700 border border-slate-200'
                    : improved
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                {deltaText}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Footer: Source / Authorship */}
      {(ownerName || noteEn || noteVi) && (
        <div className="px-4 py-2 bg-slate-50/90 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          {(noteEn || noteVi) && (
            <span className="leading-snug">{t(noteEn || '', noteVi || '')}</span>
          )}
          {ownerName && (
            <span className="inline-flex items-center gap-1 font-medium text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
              <UserCheck className="w-3 h-3 text-sky-600" />
              {ownerName}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default FormulaCard;

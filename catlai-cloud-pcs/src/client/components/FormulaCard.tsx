import React, { useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronUp, Copy } from 'lucide-react';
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
  defaultExpanded?: boolean;
}

export const FormulaCard: React.FC<FormulaCardProps> = ({
  eqNumber,
  titleEn,
  titleVi,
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
  defaultExpanded = false,
}) => {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);

  const handleCopy = () => {
    const text = `${eqNumber} ${t(titleEn, titleVi)}\nFormula: ${symbolicFormula}\nAs-Is: ${asIsStep} => ${asIsValue}\nScenario: ${currentStep} => ${currentValue}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200/90 p-4 flex flex-col justify-between gap-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
              {eqNumber}
            </span>
            {ownerName && (
              <span className="text-[11px] text-slate-400 truncate">
                {ownerName}
              </span>
            )}
          </div>
          <h4 className="font-semibold text-slate-900 text-sm mt-1.5">
            {t(titleEn, titleVi)}
          </h4>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          title={t('Copy formula & steps', 'Sao chép công thức')}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Primary Result Comparison */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-lg px-3 py-2.5 border border-slate-200/70">
        <div className="flex items-center gap-2 text-sm font-mono">
          <span className="text-slate-500">{asIsValue}</span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-bold text-slate-900">{currentValue}</span>
        </div>

        {deltaText && (
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
              neutralDelta
                ? 'bg-slate-200/70 text-slate-700'
                : improved
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {deltaText}
          </span>
        )}
      </div>

      {/* Formula + Expandable Calculation Steps */}
      <div className="space-y-2">
        <div className="rounded-lg bg-slate-100/80 px-3 py-2 font-mono text-xs text-slate-700 overflow-x-auto whitespace-nowrap">
          {symbolicFormula}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
        >
          {expanded ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              {t('Hide calculation steps', 'Ẩn bước tính chi tiết')}
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              {t('Show calculation steps', 'Xem bước thay số')}
            </>
          )}
        </button>

        {expanded && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs font-mono">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <div className="font-sans text-[11px] font-semibold text-slate-500 mb-1">
                {t('As-Is Baseline', 'Hiện trạng (As-Is)')}
              </div>
              <div className="text-slate-600 break-words leading-relaxed">
                {asIsStep}
              </div>
            </div>
            <div className="rounded-lg bg-sky-50/50 border border-sky-200 p-2.5">
              <div className="font-sans text-[11px] font-semibold text-sky-800 mb-1">
                {t('Current Scenario', 'Kịch bản Hiện tại')}
              </div>
              <div className="text-slate-800 break-words leading-relaxed">
                {currentStep}
              </div>
            </div>
            {(noteEn || noteVi) && (
              <div className="sm:col-span-2 font-sans text-xs text-slate-500 pt-1">
                {t(noteEn || '', noteVi || '')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default FormulaCard;

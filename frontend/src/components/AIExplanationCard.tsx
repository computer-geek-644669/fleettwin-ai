import React from 'react';
import { AIExplanationData } from '../types';
import { Lightbulb, AlertCircle, CheckCircle2, XCircle, Settings, ShieldAlert } from 'lucide-react';

interface AIExplanationCardProps {
  data: AIExplanationData;
}

export const AIExplanationCard: React.FC<AIExplanationCardProps> = ({ data }) => {
  return (
    <div className="rounded-2xl border border-borderwarm bg-white p-6 shadow-card space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-borderwarm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-display font-bold text-ink text-base">
              Why This Decision Was Recommended
            </h4>
            <p className="text-[11px] text-ink-muted font-mono">{data.engine_type}</p>
          </div>
        </div>
        <span className="px-2.5 py-1 text-[10.5px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] rounded-full">
          Deterministic & Auditable
        </span>
      </div>

      <div>
        <div className="text-[11px] font-bold text-ink uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-[#D97706]" />
          1. Incident Diagnosis
        </div>
        <p className="text-ink-soft leading-relaxed bg-[#FAF8F4] p-3 rounded-xl border border-borderwarm">
          {data.problem_statement}
        </p>
      </div>

      <div>
        <div className="text-[11px] font-bold text-ink uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
          2. Recommendation Rationale
        </div>
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] p-3 rounded-xl text-[#065F46] font-medium leading-relaxed">
          {data.why_recommended}
        </div>
      </div>

      {data.rejections && data.rejections.length > 0 && (
        <div>
          <div className="text-[11px] font-bold text-ink uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
            <XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
            3. Rejected / Infeasible Options
          </div>
          <div className="space-y-1.5">
            {data.rejections.map((rej) => (
              <div
                key={rej.option_code}
                className="bg-[#FEF2F2] border border-[#FECACA] p-3 rounded-xl text-[#991B1B] flex items-start gap-2"
              >
                <ShieldAlert className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">{rej.title}:</span>{' '}
                  <span className="text-[11.5px]">{rej.reason}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="text-[11px] font-bold text-ink uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
          <Settings className="w-3.5 h-3.5 text-[#1D4ED8]" />
          4. Assumptions Used
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px] text-ink-soft">
          {data.assumptions.map((asm, idx) => (
            <li
              key={idx}
              className="bg-[#FAF8F4] border border-borderwarm px-3 py-2 rounded-xl flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-[#EA580C] shrink-0" />
              <span>{asm}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

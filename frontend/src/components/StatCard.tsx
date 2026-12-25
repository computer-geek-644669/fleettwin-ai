import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  variant?: 'blue' | 'emerald' | 'amber' | 'rose' | 'default';
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = 'default',
  onClick,
}) => {
  const accentStrip = {
    blue: 'bg-[#1D4ED8]',
    emerald: 'bg-[#059669]',
    amber: 'bg-[#EA580C]',
    rose: 'bg-[#DC2626]',
    default: 'bg-[#7C3AED]',
  };

  const iconStyles = {
    blue: 'text-[#1D4ED8] bg-[#EFF6FF] border-[#DBEAFE]',
    emerald: 'text-[#059669] bg-[#ECFDF5] border-[#D1FAE5]',
    amber: 'text-[#EA580C] bg-[#FFF7ED] border-[#FFEDD5]',
    rose: 'text-[#DC2626] bg-[#FEF2F2] border-[#FEE2E2]',
    default: 'text-[#7C3AED] bg-[#F5F3FF] border-[#EDE9FE]',
  };

  return (
    <div
      onClick={onClick}
      className={`relative overflow-hidden rounded-2xl border border-borderwarm bg-white p-4 shadow-card transition-all ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-pop hover:border-[#D4CCBC]' : ''
      }`}
    >
      <div className={`absolute top-0 left-0 right-0 h-1 ${accentStrip[variant]}`} />
      <div className="flex items-start justify-between gap-2 mb-2.5 pt-1">
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-muted">
          {title}
        </span>
        <div className={`p-2 rounded-xl border ${iconStyles[variant]} shrink-0`}>
          <Icon className="w-4 h-4 stroke-[2.2]" />
        </div>
      </div>
      <div className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-ink tabular-nums leading-none mb-1.5">
        {value}
      </div>
      {subtitle && (
        <div className="text-[11.5px] text-ink-soft font-medium">
          {subtitle}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const STYLES = {
  error: {
    wrap: 'border-red-500/40 bg-red-500/10 text-red-100',
    Icon: AlertCircle,
    iconCls: 'text-red-400',
    role: 'alert',
  },
  success: {
    wrap: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100',
    Icon: CheckCircle2,
    iconCls: 'text-emerald-400',
    role: 'status',
  },
  info: {
    wrap: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100',
    Icon: Info,
    iconCls: 'text-cyan-300',
    role: 'status',
  },
};

export function AlertBanner({ variant = 'info', message, className = '', children }) {
  if (!message && !children) return null;
  const cfg = STYLES[variant] || STYLES.info;
  const Icon = cfg.Icon;

  return (
    <div
      role={cfg.role}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${cfg.wrap} ${className}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconCls}`} aria-hidden="true" />
      <div className="flex-1">{children || message}</div>
    </div>
  );
}

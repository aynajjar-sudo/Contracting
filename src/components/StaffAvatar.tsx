import React from 'react';

export function getStaffInitials(name?: string): string {
  if (!name) return '??';
  const clean = name.trim();
  const parts = clean.split(/\s+/);
  if (parts.length === 1) {
    return clean.substring(0, Math.min(2, clean.length)).toUpperCase();
  }
  const first = parts[0][0] || '';
  const last = parts[parts.length - 1][0] || '';
  return (first + last).toUpperCase();
}

// Deterministic pleasing color gradients based on initials/name
function getStaffGradient(name?: string, _staffColorHex?: string, role?: string): string {
  if (role === 'head_of_contracting') {
    return 'bg-gradient-to-tr from-amber-600 via-yellow-600 to-amber-500 text-slate-950 font-black shadow-amber-500/20';
  }
  if (role === 'sourcing_leadership') {
    return 'bg-gradient-to-tr from-purple-700 via-indigo-700 to-purple-600 text-white shadow-purple-500/20';
  }
  if (role === 'contracting') {
    return 'bg-gradient-to-tr from-blue-700 via-sky-600 to-blue-500 text-white shadow-blue-500/20';
  }
  if (role === 'sourcing_data_entry') {
    return 'bg-gradient-to-tr from-amber-700 via-orange-600 to-amber-500 text-white shadow-amber-500/20';
  }
  if (role === 'sourcing_qc') {
    return 'bg-gradient-to-tr from-indigo-700 via-cyan-700 to-indigo-500 text-white shadow-indigo-500/20';
  }

  // Fallback palette by name character code
  const palettes = [
    'bg-gradient-to-tr from-blue-600 to-indigo-600 text-white',
    'bg-gradient-to-tr from-purple-600 to-pink-600 text-white',
    'bg-gradient-to-tr from-emerald-600 to-teal-600 text-white',
    'bg-gradient-to-tr from-amber-600 to-orange-600 text-white',
    'bg-gradient-to-tr from-rose-600 to-red-600 text-white',
    'bg-gradient-to-tr from-cyan-600 to-blue-600 text-white',
  ];

  const code = (name || 'NOW').charCodeAt(0) + (name || 'NOW').charCodeAt(Math.max(0, (name || 'NOW').length - 1));
  return palettes[code % palettes.length];
}

export interface StaffAvatarProps {
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  role?: string;
  staffColorHex?: string;
  className?: string;
  showOnlineDot?: boolean;
}

export const StaffAvatar: React.FC<StaffAvatarProps> = ({
  name = 'Staff',
  size = 'md',
  role,
  staffColorHex,
  className = '',
  showOnlineDot = false
}) => {
  const initials = getStaffInitials(name);
  const gradient = getStaffGradient(name, staffColorHex, role);

  const sizeClasses = {
    xs: 'w-5 h-5 text-[9px]',
    sm: 'w-6 h-6 text-[10px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm',
    xl: 'w-12 h-12 text-base',
    '2xl': 'w-16 h-16 text-xl'
  };

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizeClasses[size]} rounded-full flex items-center justify-center font-extrabold tracking-tight select-none shadow-sm ring-1 ring-white/20 dark:ring-slate-800 ${gradient} ${className}`}
        title={name}
        aria-label={name}
      >
        <span>{initials}</span>
      </div>
      {showOnlineDot && (
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900 absolute bottom-0 right-0" />
      )}
    </div>
  );
};

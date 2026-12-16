export interface ValidityStatus {
  formattedRange: string;
  daysRemaining: number;
  totalDays: number;
  status: 'active' | 'expiring_soon' | 'expired' | 'future';
  statusLabel: string;
  badgeClass: string;
}

/**
 * Calculates real-time validity information, days remaining, and status indicators
 * for live contracts and promotions.
 */
export function calculateContractValidity(
  validFrom?: string,
  validTo?: string,
  referenceDate: Date = new Date()
): ValidityStatus {
  if (!validFrom || !validTo) {
    return {
      formattedRange: 'Open Validity / Unspecified',
      daysRemaining: 999,
      totalDays: 365,
      status: 'active',
      statusLabel: 'Active Unrestricted',
      badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
    };
  }

  const start = new Date(validFrom);
  const end = new Date(validTo);
  const now = new Date(referenceDate);

  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  now.setHours(12, 0, 0, 0);

  const msPerDay = 1000 * 60 * 60 * 24;
  const daysRemaining = Math.ceil((end.getTime() - now.getTime()) / msPerDay);
  const totalDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / msPerDay));

  const formatOptions: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' };
  const formattedRange = `${start.toLocaleDateString('en-US', formatOptions)} - ${end.toLocaleDateString('en-US', formatOptions)}`;

  if (now.getTime() < start.getTime()) {
    const daysUntilStart = Math.ceil((start.getTime() - now.getTime()) / msPerDay);
    return {
      formattedRange,
      daysRemaining,
      totalDays,
      status: 'future',
      statusLabel: `Starts in ${daysUntilStart}d`,
      badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border-blue-300 dark:border-blue-800',
    };
  }

  if (daysRemaining < 0) {
    return {
      formattedRange,
      daysRemaining: 0,
      totalDays,
      status: 'expired',
      statusLabel: `Expired ${Math.abs(daysRemaining)}d ago`,
      badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-800',
    };
  }

  if (daysRemaining <= 30) {
    return {
      formattedRange,
      daysRemaining,
      totalDays,
      status: 'expiring_soon',
      statusLabel: `Expiring soon (${daysRemaining}d left)`,
      badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-800',
    };
  }

  return {
    formattedRange,
    daysRemaining,
    totalDays,
    status: 'active',
    statusLabel: `Active (${daysRemaining}d left)`,
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  };
}

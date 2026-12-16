import type { ContractPromotionItem } from '../types/crm.ts';

export type PipelineSortMode = 'auto_priority' | 'deadline' | 'priority' | 'date' | 'hotel';

/**
 * Calculates days remaining until the contract/promo validity deadline (validTo).
 * Positive number = days until deadline.
 * Negative number = days overdue.
 * If validTo is absent or unparseable, returns 9999.
 */
export function getContractDeadlineDays(
  contract: Pick<ContractPromotionItem, 'validTo'>,
  referenceDate: Date = new Date()
): number {
  if (!contract.validTo) return 9999;
  const deadline = new Date(contract.validTo);
  if (isNaN(deadline.getTime())) return 9999;

  // Compare at day resolution
  const ref = new Date(referenceDate);
  ref.setHours(0, 0, 0, 0);
  deadline.setHours(23, 59, 59, 999);

  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.ceil((deadline.getTime() - ref.getTime()) / msPerDay);
}

/**
 * Calculates an overall urgency and priority score for automated sorting.
 * Higher score = higher ranking (placed at the top of the pipeline list).
 * 
 * Weights:
 * - Priority level ('urgent' +10,000, 'high' +5,000, 'medium' +1,500, 'low' +300)
 * - Urgent task flags (e.g. Flash Sale / Urgent Loading +7,000, high +3,500)
 * - Deadline proximity (overdue/today +9,000, <=3 days +7,500, <=7 days +5,500, <=14 days +3,500, <=30 days +1,500)
 * - Revision needed status (+4,000 for QC discrepancy requiring immediate fix)
 */
export function getContractUrgencyScore(
  contract: ContractPromotionItem,
  referenceDate: Date = new Date()
): number {
  let score = 0;

  // 1. Priority Flag / Level
  if (contract.priority === 'urgent') {
    score += 10000;
  } else if (contract.priority === 'high') {
    score += 5000;
  } else if (contract.priority === 'medium') {
    score += 1500;
  } else {
    score += 300;
  }

  // 2. High Priority Task Flags (e.g. Flash Sale, Urgent Loading, Priority VIP)
  const taskFlagLabel = contract.taskFlag?.label?.toLowerCase() || '';
  if (
    taskFlagLabel.includes('urgent') ||
    taskFlagLabel.includes('flash') ||
    taskFlagLabel.includes('critical')
  ) {
    score += 7000;
  } else if (
    taskFlagLabel.includes('high') ||
    taskFlagLabel.includes('vip') ||
    taskFlagLabel.includes('special')
  ) {
    score += 3500;
  }

  // 3. Deadline Proximity
  const daysLeft = getContractDeadlineDays(contract, referenceDate);
  if (daysLeft !== 9999) {
    if (daysLeft < 0) {
      // Overdue: needs critical immediate dispatch
      score += 9000;
    } else if (daysLeft === 0) {
      // Due today
      score += 8500;
    } else if (daysLeft <= 3) {
      // Critical (1 to 3 days remaining)
      score += 7500;
    } else if (daysLeft <= 7) {
      // Very urgent (4 to 7 days remaining)
      score += 5500;
    } else if (daysLeft <= 14) {
      // Near deadline (8 to 14 days)
      score += 3500;
    } else if (daysLeft <= 30) {
      // Upcoming deadline (15 to 30 days)
      score += 1500;
    }
  }

  // 4. Revision needed / Missing Points inquiry flagged
  if (contract.stage === 'revision_needed' || contract.stage === 'missing_points') {
    score += 4000;
  }

  return score;
}

/**
 * Sorts contracts according to the selected PipelineSortMode.
 */
export function sortContracts(
  contracts: ContractPromotionItem[],
  sortBy: PipelineSortMode,
  referenceDate: Date = new Date()
): ContractPromotionItem[] {
  return [...contracts].sort((a, b) => {
    if (sortBy === 'auto_priority') {
      const scoreA = getContractUrgencyScore(a, referenceDate);
      const scoreB = getContractUrgencyScore(b, referenceDate);
      if (scoreB !== scoreA) {
        return scoreB - scoreA; // Highest score first
      }

      // Tie-breaker 1: nearest deadline first
      const daysA = getContractDeadlineDays(a, referenceDate);
      const daysB = getContractDeadlineDays(b, referenceDate);
      if (daysA !== daysB) {
        return daysA - daysB;
      }

      // Tie-breaker 2: newest update
      return (b.lastUpdatedDate || b.approachedDate || '').localeCompare(
        a.lastUpdatedDate || a.approachedDate || ''
      );
    }

    if (sortBy === 'deadline') {
      const daysA = getContractDeadlineDays(a, referenceDate);
      const daysB = getContractDeadlineDays(b, referenceDate);
      if (daysA !== daysB) {
        return daysA - daysB; // Nearest deadline first
      }
      return (b.lastUpdatedDate || b.approachedDate || '').localeCompare(
        a.lastUpdatedDate || a.approachedDate || ''
      );
    }

    if (sortBy === 'priority') {
      const pOrder: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };
      const diff = (pOrder[b.priority] || 0) - (pOrder[a.priority] || 0);
      if (diff !== 0) return diff;
      return (b.lastUpdatedDate || b.approachedDate || '').localeCompare(
        a.lastUpdatedDate || a.approachedDate || ''
      );
    }

    if (sortBy === 'hotel') {
      return (a.hotelName || '').localeCompare(b.hotelName || '');
    }

    // Default 'date' (newest first)
    return (b.lastUpdatedDate || b.approachedDate || '').localeCompare(
      a.lastUpdatedDate || a.approachedDate || ''
    );
  });
}

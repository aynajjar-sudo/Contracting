import { calculateMarketManagerPerformances, calculateSourcingStaffPerformances } from './crmLogic.ts';
import type { 
  TeamMember, 
  ContractPromotionItem, 
  StaffPenalty, 
  ContractingEmailTask,
  SourcingStaffPerformance, 
  MarketManagerPerformance 
} from '../types/crm.ts';

export const exportStaffPerformanceLeaderboardCSV = (
  teamMembers: TeamMember[],
  contracts: ContractPromotionItem[],
  penalties: StaffPenalty[],
  emailTasks: ContractingEmailTask[]
) => {
  const sourcingPerformances = calculateSourcingStaffPerformances(teamMembers, contracts, penalties, emailTasks, 'quarterly');
  const mmPerformances = calculateMarketManagerPerformances(teamMembers, contracts, 'quarterly');

  const dataEntryStaff = sourcingPerformances.filter((s: SourcingStaffPerformance) => s.roleType === 'data_entry');
  const qcStaff = sourcingPerformances.filter((s: SourcingStaffPerformance) => s.roleType === 'qc');

  const headers = [
    'Quarter',
    'Division / Role Tier',
    'Rank in Team',
    'Staff Member Name',
    'Role & Level',
    'Job Title',
    'Target Deals',
    'Primary Deliverables (Loaded / Set Live / Approached)',
    'In Progress / Under Review',
    'Revisions / Flagged',
    'Avg Difficulty (1-10)',
    'Difficulty Points (+)',
    'On Mail Duty Actions',
    'On Mail Bonus Points (+)',
    'Mistake Minus Points (-)',
    'Final Net Performance Score',
    'Efficiency / Attainment (%)',
    'Top Achiever Award',
    'Penalties & Notes'
  ];

  const rows: (string | number)[][] = [];

  // 1. Data Entry Specialists
  dataEntryStaff.forEach((s: SourcingStaffPerformance, idx: number) => {
    const fullMember = teamMembers.find((m) => m.id === s.memberId);
    const penaltiesStr = (s.penaltiesList || []).map((p: any) => `${p.points}pts: ${p.reason}`).join('; ');
    rows.push([
      'Q4 2026',
      'Sourcing Data Entry (Level 1)',
      `#${idx + 1}`,
      s.name,
      'Data Entry Specialist',
      s.title || 'Data Entry Specialist',
      fullMember?.monthlyTarget || 8,
      `${s.completedAndLoaded} Loaded (${s.contractsLoadedCount || 0} Contracts, ${s.promotionsLoadedCount || 0} Promos)`,
      `${s.currentlyLoading} Active Loading`,
      `${s.revisionRequiredCount} Revisions`,
      s.avgDifficultyHandled,
      s.totalDifficultyPoints,
      s.stopSellActionsHandled,
      s.stopSellPoints,
      s.penaltiesTotal > 0 ? -s.penaltiesTotal : 0,
      s.totalPerformanceScore,
      `${s.targetProgressPercent}%`,
      s.isTopAchiever ? '🏆 TOP ACHIEVER (DATA ENTRY)' : 'Ranked Specialist',
      penaltiesStr || 'No penalties'
    ]);
  });

  // 2. QC Specialists
  qcStaff.forEach((qc: SourcingStaffPerformance, idx: number) => {
    const fullMember = teamMembers.find((m) => m.id === qc.memberId);
    const penaltiesStr = (qc.penaltiesList || []).map((p: any) => `${p.points}pts: ${p.reason}`).join('; ');
    rows.push([
      'Q4 2026',
      'Sourcing Quality Control (Level 2)',
      `#${idx + 1}`,
      qc.name,
      'Quality Control Specialist',
      qc.title || 'Quality Control Lead',
      fullMember?.monthlyTarget || 8,
      `${qc.setLiveCount} Set LIVE`,
      `${qc.auditedCount - qc.setLiveCount} Under QC`,
      `${qc.returnedForRevisionCount} Returned`,
      qc.avgDifficultyHandled,
      qc.totalDifficultyPoints,
      qc.stopSellActionsHandled,
      qc.stopSellPoints,
      qc.penaltiesTotal > 0 ? -qc.penaltiesTotal : 0,
      qc.totalPerformanceScore,
      `${qc.slaTurnaroundEfficiency}%`,
      qc.isTopAchiever ? '🏆 TOP ACHIEVER (QUALITY CONTROL)' : 'Ranked Specialist',
      penaltiesStr || 'No penalties'
    ]);
  });

  // 3. Market Managers
  mmPerformances.forEach((mm: MarketManagerPerformance, idx: number) => {
    const fullMember = teamMembers.find((m) => m.id === mm.memberId);
    const target = fullMember?.monthlyTarget || 6;
    rows.push([
      'Q4 2026',
      'Market Management (Commercial)',
      `#${idx + 1}`,
      mm.name,
      'Market Manager',
      mm.title || 'Market Manager',
      target,
      `${mm.totalApproached} Approached (${mm.contractsCount} Contracts, ${mm.promotionsCount} Promos)`,
      `${mm.inSourcingPipelineCount} In Sourcing Queue`,
      '0',
      'N/A',
      'N/A',
      'N/A',
      'N/A',
      0,
      mm.totalApproached,
      `${mm.targetProgressPercent}%`,
      mm.totalApproached >= target ? 'Target Met' : 'In Progress',
      `Assigned Countries: ${(fullMember?.assignedCountries || []).join(', ') || 'Global'}`
    ]);
  });

  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers, ...rows].map((row) =>
    row.map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`).join(',')
  ).join('\n');

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `NOW_Staff_Performance_Complete_Quarterly_Review_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

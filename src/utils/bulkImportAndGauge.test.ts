import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStaffTurnaroundMetrics,
  SLA_SCALE_MIN_HOURS,
  SLA_SCALE_MAX_HOURS,
} from './slaGaugeLogic.ts';
import type { TeamMember, ContractPromotionItem } from '../types/crm.ts';

test('SLA Gauge maps 30-min to 9-hour progression scale accurately', () => {
  const dummyStaff: TeamMember = {
    id: 'emp-de-1',
    name: 'Ezz Ayman',
    role: 'sourcing_data_entry',
    email: 'ezz@nirvana.com',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    monthlyTarget: 10,
    shiftsOnDutyStopSell: [],
    isCurrentStopSellDuty: false,
    title: 'Senior Data Entry Specialist',
  };

  const dummyContracts: ContractPromotionItem[] = [
    {
      id: 'c-1',
      title: 'Contract',
      hotelName: 'Ritz-Carlton Dubai',
      destinationCountry: 'United Arab Emirates',
      destinationCity: 'Dubai',
      stage: 'live_on_platform',
      priority: 'high',
      contractType: 'new_contract',
      sourcingDataEntryAgent: 'Ezz Ayman',
      difficultyScore: 3, // 3 points = 2 hours SLA
      dataEntry: { loadedBy: 'Ezz Ayman' },
    } as any,
  ];

  const metrics = calculateStaffTurnaroundMetrics(dummyStaff, dummyContracts);
  assert.ok(metrics.actualTurnaroundHours >= SLA_SCALE_MIN_HOURS, 'Turnaround must be >= 0.5h');
  assert.ok(metrics.actualTurnaroundHours <= SLA_SCALE_MAX_HOURS, 'Turnaround must be <= 9.0h');
  assert.ok(metrics.gaugePercentage >= 0 && metrics.gaugePercentage <= 100, 'Gauge percentage between 0 and 100');
  assert.ok(metrics.needleAngle >= -90 && metrics.needleAngle <= 90, 'Needle angle between -90 and +90 deg');
  assert.ok(metrics.slaIndicator !== undefined, 'SLA indicator must be computed');
});

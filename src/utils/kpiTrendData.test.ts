import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generate30DayKPITrend,
  computeKPIPeriodComparison,
  type KPITrendResult,
} from './kpiTrendData.ts';

test('generate30DayKPITrend returns exactly 30 chronological data points', () => {
  const result = generate30DayKPITrend('approached', 18);
  assert.equal(result.points.length, 30);
  
  // Verify strictly chronological
  for (let i = 1; i < result.points.length; i++) {
    assert.ok(result.points[i].date.getTime() > result.points[i - 1].date.getTime());
  }

  // Last point strictly equals current value
  assert.equal(result.points[29].value, 18);
});

test('generate30DayKPITrend correctly calculates percentage change and bounds', () => {
  const result = generate30DayKPITrend('live', 50);
  assert.equal(result.points[29].value, 50);
  assert.ok(result.minValue <= result.maxValue);
  assert.ok(typeof result.changePercent === 'number');
  assert.equal(result.isPositive, result.changePercent >= 0);
});

test('generate30DayKPITrend safely handles 0 current value without synthetic spikes', () => {
  for (const kind of ['data_entry', 'qc_audit', 'stop_sells'] as const) {
    const result = generate30DayKPITrend(kind, 0);
    assert.equal(result.points.length, 30);
    assert.equal(result.points[29].value, 0);
    assert.equal(result.changePercent, 0);
    assert.ok(result.points.every((p) => p.value === 0));
  }
});

function buildSyntheticTrend(values: number[]): KPITrendResult {
  const base = new Date('2026-11-01T00:00:00Z');
  const points = values.map((value, idx) => {
    const d = new Date(base);
    d.setDate(d.getDate() + idx);
    return {
      date: d,
      dateStr: d.toISOString().split('T')[0],
      dayLabel: `Day ${idx + 1}`,
      value,
    };
  });
  return {
    points,
    changePercent: 0,
    minValue: Math.min(...values),
    maxValue: Math.max(...values),
    isPositive: true,
  };
}

test('computeKPIPeriodComparison compares 7d and 30d anchors accurately', () => {
  // 30 points: day 0 = 10, day 22 (len-8) = 12, day 29 = 15
  const values = Array.from({ length: 30 }, (_, i) => {
    if (i === 0) return 10;
    if (i === 22) return 12;
    if (i === 29) return 15;
    return 11;
  });
  const trend = buildSyntheticTrend(values);

  const comp7d = computeKPIPeriodComparison(trend, '7d', 'higher_is_better');
  assert.equal(comp7d.currentValue, 15);
  assert.equal(comp7d.previousValue, 12);
  assert.equal(comp7d.delta, 3);
  assert.equal(comp7d.changePercent, 25);
  assert.equal(comp7d.direction, 'up');
  assert.equal(comp7d.sentiment, 'favorable');
  assert.equal(comp7d.windowPoints.length, 8);
  assert.equal(comp7d.periodLabel, 'Prev 7d');

  const comp30d = computeKPIPeriodComparison(trend, '30d', 'higher_is_better');
  assert.equal(comp30d.currentValue, 15);
  assert.equal(comp30d.previousValue, 10);
  assert.equal(comp30d.delta, 5);
  assert.equal(comp30d.changePercent, 50);
  assert.equal(comp30d.direction, 'up');
  assert.equal(comp30d.sentiment, 'favorable');
  assert.equal(comp30d.windowPoints.length, 30);
  assert.equal(comp30d.periodLabel, 'Prev 30d');
});

test('computeKPIPeriodComparison respects lower_is_better polarity for backlog KPIs', () => {
  const values = Array.from({ length: 30 }, (_, i) => (i === 22 ? 6 : i === 29 ? 3 : 4));
  const trend = buildSyntheticTrend(values);

  // Backlog dropped from 6 to 3 -> down is favorable
  const backlogDown = computeKPIPeriodComparison(trend, '7d', 'lower_is_better');
  assert.equal(backlogDown.direction, 'down');
  assert.equal(backlogDown.delta, -3);
  assert.equal(backlogDown.changePercent, -50);
  assert.equal(backlogDown.sentiment, 'favorable');

  // Backlog increased from 2 to 5 -> up is unfavorable
  const valuesUp = Array.from({ length: 30 }, (_, i) => (i === 22 ? 2 : i === 29 ? 5 : 3));
  const backlogUp = computeKPIPeriodComparison(buildSyntheticTrend(valuesUp), '7d', 'lower_is_better');
  assert.equal(backlogUp.direction, 'up');
  assert.equal(backlogUp.delta, 3);
  assert.equal(backlogUp.changePercent, 150);
  assert.equal(backlogUp.sentiment, 'unfavorable');
});

test('computeKPIPeriodComparison handles flat values, zero baseline, and empty trends', () => {
  const flatTrend = buildSyntheticTrend(Array(30).fill(4));
  const flat = computeKPIPeriodComparison(flatTrend, '7d', 'higher_is_better');
  assert.equal(flat.direction, 'flat');
  assert.equal(flat.sentiment, 'neutral');
  assert.equal(flat.delta, 0);
  assert.equal(flat.changePercent, 0);

  const zeroToPositive = buildSyntheticTrend(
    Array.from({ length: 30 }, (_, i) => (i === 29 ? 4 : 0))
  );
  const pos = computeKPIPeriodComparison(zeroToPositive, '7d', 'higher_is_better');
  assert.equal(pos.delta, 4);
  assert.equal(pos.changePercent, 100);
  assert.equal(pos.direction, 'up');

  const empty = computeKPIPeriodComparison(
    { points: [], changePercent: 0, minValue: 0, maxValue: 0, isPositive: true },
    '30d'
  );
  assert.equal(empty.direction, 'flat');
  assert.equal(empty.windowPoints.length, 0);
});


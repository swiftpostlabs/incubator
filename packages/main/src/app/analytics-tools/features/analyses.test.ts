import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { ColumnType, ParsedDataset } from '../types/analytics.ts';
import { performBusinessAnalytics } from './business-analytics/businessAnalytics.ts';
import { detectColumnType } from './data-processing/dataParser.ts';
import { performStatisticalAnalysis } from './statistical-analysis/statisticalAnalysis.ts';

const datasetOf = (
  types: Record<string, ColumnType>,
  rows: Record<string, unknown>[],
): ParsedDataset => ({
  id: 'test',
  fileName: 'test.json',
  fileSize: 0,
  format: 'json',
  rows,
  columns: Object.entries(types).map(([name, type]) => ({
    name,
    originalName: name,
    type,
    sampleValues: [],
    uniqueCount: 0,
    nullCount: 0,
    nullPercentage: 0,
  })),
  rowCount: rows.length,
  uploadedAt: new Date(0),
  processingTime: 0,
});

const repeat = <TValue>(
  count: number,
  create: (index: number) => TValue,
): TValue[] => Array.from({ length: count }, (_, index) => create(index));

describe('detectColumnType', () => {
  test('gives the same answer for short and long columns', () => {
    const columns: [ColumnType, (index: number) => unknown][] = [
      ['number', (index) => 2000 + index * 1.5],
      ['number', (index) => String(index)],
      [
        'date',
        (index) => `2026-12-${String((index % 28) + 1).padStart(2, '0')}`,
      ],
      ['date', (index) => new Date(2026, 0, index)],
      ['boolean', (index) => index % 2 === 0],
      ['string', (index) => `Product ${index}`],
    ];
    for (const [type, create] of columns) {
      for (const count of [10, 1000]) {
        const values = repeat(count, create);
        assert.equal(detectColumnType(values), type, `${count}: ${values[1]}`);
      }
    }
  });

  test('recognises common ways to write a date', () => {
    for (const date of [
      '12/01/2026',
      '1 Dec 2026',
      'Dec 1, 2026',
      'Tue, Dec 1, 2026',
      '2026-12',
      '2026-12-01T10:00:00Z',
    ]) {
      assert.equal(detectColumnType([date]), 'date', date);
    }
  });

  test('does not take blank text for a number', () => {
    assert.equal(detectColumnType(['', ' ', 'a']), 'string');
  });
});

describe('performStatisticalAnalysis', () => {
  const analyze = (values: number[]) =>
    performStatisticalAnalysis(
      datasetOf(
        { v: 'number' },
        values.map((v) => ({ v })),
      ),
    ).distributions[0];

  // The logistic curve is close to normal only near its middle, so scale it.
  const bellShaped = repeat(400, (index) => {
    const p = (index + 0.5) / 400;
    return (p ** 0.135 - (1 - p) ** 0.135) / 0.1975;
  });

  test('tells bell-shaped from skewed data', () => {
    const bell = analyze(bellShaped);
    assert.equal(bell.isNormal, true);
    assert.ok(bell.normalityTest && bell.normalityTest.pValue > 0.5);
    const skewed = analyze(bellShaped.map((value) => Math.exp(2 * value)));
    assert.equal(skewed.isNormal, false);
    assert.ok(skewed.normalityTest && skewed.normalityTest.pValue < 0.001);
  });

  test('counts every value in the histogram', () => {
    for (const values of [repeat(50, (index) => index / 7), [5, 5, 5]]) {
      const total = analyze(values).histogram.reduce(
        (sum, { count }) => sum + count,
        0,
      );
      assert.equal(total, values.length);
    }
  });

  test('correlates values of the same row, skipping gaps', () => {
    const rows = repeat(10, (index) => ({ a: index, b: index * index }));
    const withGap = [{ a: null, b: 500 }, ...rows, { a: 3, b: null }];
    const correlate = (data: Record<string, unknown>[]) =>
      performStatisticalAnalysis(datasetOf({ a: 'number', b: 'number' }, data))
        .correlations?.[0];
    assert.deepEqual(correlate(withGap), correlate(rows));
    assert.ok(Math.abs((correlate(rows)?.spearman ?? 0) - 1) < 1e-9);
  });

  test('gives the same rank correlation in any row order', () => {
    const rows = [1, 1, 1, 2, 2, 3].map((a, index) => ({
      a,
      b: [4, 2, 6, 1, 5, 3][index],
    }));
    const getSpearman = (data: Record<string, unknown>[]) =>
      performStatisticalAnalysis(datasetOf({ a: 'number', b: 'number' }, data))
        .correlations?.[0].spearman ?? NaN;
    const difference = getSpearman(rows) - getSpearman([...rows].reverse());
    assert.ok(Math.abs(difference) < 1e-9);
  });
});

describe('performBusinessAnalytics', () => {
  test('calls the best customers champions', () => {
    // Customer 8 buys most often, spends most, and bought last.
    const rows = repeat(8, (index) => index + 1).flatMap((customer) =>
      repeat(customer, () => ({
        date: `2026-01-0${customer}`,
        revenue: customer * 10,
        customer: `c${customer}`,
      })),
    );
    const { rfmAnalysis } = performBusinessAnalytics(
      datasetOf({ date: 'date', revenue: 'number', customer: 'string' }, rows),
    );
    const champions = rfmAnalysis?.find(
      ({ segment }) => segment === 'Champions',
    );
    assert.equal(champions?.customers, 2);
    assert.equal(champions.avgFrequency, 7.5);
    assert.equal(champions.avgMonetary, (490 + 640) / 2);
  });
});

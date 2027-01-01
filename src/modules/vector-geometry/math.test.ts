import { describe, expect, it } from 'vitest';
import {
  addVectors,
  angleDegrees,
  crossProduct,
  dotProduct,
  intersectLinePlane,
  lineRelation,
  parseVector3,
  planeEquation,
  vectorLength,
} from './math';

describe('vector geometry calculations', () => {
  it('parses three semicolon-separated coordinates and rejects malformed vectors', () => {
    expect(parseVector3('1; -2.5; 3')).toEqual([1, -2.5, 3]);
    expect(() => parseVector3('1; 2')).toThrow('drei endliche Koordinaten');
    expect(() => parseVector3('1e51; 2; 3')).toThrow('|x|, |y|, |z| ≤ 1e50');
  });

  it('calculates common vector operations and handles a zero-vector angle', () => {
    expect(addVectors([1, 2, 3], [3, 2, 1])).toEqual([4, 4, 4]);
    expect(dotProduct([1, 0, 0], [0, 1, 0])).toBe(0);
    expect(crossProduct([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(vectorLength([2, 3, 6])).toBe(7);
    expect(angleDegrees([1, 0, 0], [0, 1, 0])).toBe(90);
    expect(angleDegrees([0, 0, 0], [1, 0, 0])).toBeNull();
  });

  it('classifies intersecting, parallel, coincident, and skew lines', () => {
    expect(lineRelation([0, 0, 0], [1, 0, 0], [1, -1, 0], [0, 1, 0]))
      .toMatchObject({ kind: 'intersection', point: [1, 0, 0] });
    expect(lineRelation([0, 0, 0], [1, 0, 0], [0, 1, 0], [2, 0, 0]).kind).toBe('parallel');
    expect(lineRelation([0, 0, 0], [1, 0, 0], [2, 0, 0], [2, 0, 0]).kind).toBe('coincident');
    expect(lineRelation([0, 0, 0], [1, 0, 0], [0, 1, 1], [0, 1, 0]).kind).toBe('skew');
    expect(() => lineRelation([0, 0, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0]))
      .toThrow('Nullvektor');
  });

  it('intersects a line and plane and distinguishes parallel or contained lines', () => {
    expect(intersectLinePlane([0, 0, 0], [0, 0, 1], [0, 0, 3], [0, 0, 1]))
      .toMatchObject({ kind: 'point', point: [0, 0, 3], parameter: 3 });
    expect(intersectLinePlane([0, 0, 0], [1, 0, 0], [0, 0, 2], [0, 0, 1]).kind)
      .toBe('parallel');
    expect(intersectLinePlane([0, 0, 2], [1, 0, 0], [0, 0, 2], [0, 0, 1]).kind)
      .toBe('contained');
    expect(planeEquation([1, 2, 3], [0, 0, 1])).toEqual({
      coefficients: [0, 0, 1],
      constant: 3,
    });
  });
});

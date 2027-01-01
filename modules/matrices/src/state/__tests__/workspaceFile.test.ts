import { describe, expect, it } from 'vitest';
import {
  MAX_WORKSPACE_FILE_SIZE,
  parseWorkspaceFile,
  serializeWorkspaceFile,
} from '../workspaceFile';

describe('workspace JSON files', () => {
  const workspace = {
    matrixA: [[1, 2, 3], [4, 5, 6]],
    matrixB: [[7, 8], [9, 10], [11, 12]],
    rhs: [13, 14],
  };

  it('round-trips rectangular matrices and the solver vector', () => {
    expect(parseWorkspaceFile(serializeWorkspaceFile(workspace))).toEqual(workspace);
  });

  it('rejects malformed, incompatible, invalid-shape, and oversized imports', () => {
    const invalidShape = JSON.stringify({
      format: 'matrixpro-zenith-workspace',
      version: 1,
      ...workspace,
      matrixA: [[1, 2], [3]],
    });
    const unsupportedVersion = JSON.stringify({
      format: 'matrixpro-zenith-workspace',
      version: 2,
      ...workspace,
    });

    expect(() => parseWorkspaceFile('{invalid')).toThrow('kein gültiges JSON');
    expect(() => parseWorkspaceFile(invalidShape)).toThrow('Matrizen müssen rechteckig sein');
    expect(() => parseWorkspaceFile(unsupportedVersion)).toThrow('Version werden nicht unterstützt');
    expect(() => parseWorkspaceFile(' '.repeat(MAX_WORKSPACE_FILE_SIZE + 1))).toThrow('zu groß');
  });
});

// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDefaultWorkspace,
  loadWorkspace,
  saveWorkspace,
  WORKSPACE_STORAGE_KEY,
} from '../workspacePersistence';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('workspace persistence', () => {
  it('round-trips full-precision matrices and the solver vector', () => {
    const workspace = createDefaultWorkspace();
    workspace.matrixA[0] = [4, 1 / 3, -1];
    workspace.rhs = [-1.25, 2, 3];

    expect(saveWorkspace(workspace)).toBeNull();
    expect(loadWorkspace()).toEqual({ workspace, notice: null });
  });

  it('persists independent rectangular shapes for A and B', () => {
    const workspace = {
      matrixA: [[1, 2, 3], [4, 5, 6]],
      matrixB: [[7, 8], [9, 10], [11, 12]],
      rhs: [13, 14],
    };

    expect(saveWorkspace(workspace)).toBeNull();
    expect(loadWorkspace()).toEqual({ workspace, notice: null });
  });

  it('migrates a valid legacy square workspace to the current storage version', () => {
    const workspace = createDefaultWorkspace();
    window.localStorage.setItem(
      'matrixpro-zenith.workspace.v1',
      JSON.stringify({ version: 1, ...workspace })
    );

    expect(loadWorkspace()).toEqual({ workspace, notice: null });
    const stored: unknown = JSON.parse(window.localStorage.getItem(WORKSPACE_STORAGE_KEY) ?? '{}');
    expect(stored).toMatchObject({ version: 2 });
  });

  it('falls back visibly when saved JSON cannot be parsed', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, '{invalid');

    const loaded = loadWorkspace();

    expect(loaded.workspace).toEqual(createDefaultWorkspace());
    expect(loaded.notice).toContain('konnte nicht gelesen werden');
    expect(consoleError).toHaveBeenCalledOnce();
  });

  it('reports local storage write failures instead of claiming data was saved', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is unavailable.', 'QuotaExceededError');
    });

    expect(saveWorkspace(createDefaultWorkspace())).toContain('fehlgeschlagen');
  });
});

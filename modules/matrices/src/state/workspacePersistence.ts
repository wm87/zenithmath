import type { Matrix } from '../math/linalg';

export interface WorkspaceState {
  matrixA: Matrix;
  matrixB: Matrix;
  rhs: number[];
}

interface StoredWorkspaceV1 extends WorkspaceState {
  version: 1;
}

interface StoredWorkspaceV2 extends WorkspaceState {
  version: 2;
}

export interface WorkspaceLoadResult {
  workspace: WorkspaceState;
  notice: string | null;
}

export const WORKSPACE_STORAGE_KEY = 'matrixpro-zenith.workspace.v2';
const LEGACY_WORKSPACE_STORAGE_KEY = 'matrixpro-zenith.workspace.v1';
export const MIN_MATRIX_DIMENSION = 1;
export const MAX_MATRIX_DIMENSION = 6;

const DEFAULT_MATRIX_A: Matrix = [
  [4, 1, -1],
  [1, 3, 0],
  [-1, 0, 2],
];
const DEFAULT_MATRIX_B: Matrix = [
  [2, -1, 0],
  [-1, 2, -1],
  [0, -1, 2],
];

export function createDefaultWorkspace(): WorkspaceState {
  return {
    matrixA: DEFAULT_MATRIX_A.map((row) => [...row]),
    matrixB: DEFAULT_MATRIX_B.map((row) => [...row]),
    rhs: [1, 2, 3],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumberArray(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  );
}

export function isValidWorkspaceMatrix(value: unknown): value is Matrix {
  if (
    !Array.isArray(value) ||
    value.length < MIN_MATRIX_DIMENSION ||
    value.length > MAX_MATRIX_DIMENSION
  ) {
    return false;
  }
  const matrix = value;
  const firstRow: unknown = matrix[0];
  return (
    Array.isArray(firstRow) &&
    firstRow.length >= MIN_MATRIX_DIMENSION &&
    firstRow.length <= MAX_MATRIX_DIMENSION &&
    matrix.every((row) => isFiniteNumberArray(row) && row.length === firstRow.length)
  );
}

export function isValidWorkspaceData(value: unknown): value is WorkspaceState {
  if (
    !isRecord(value) ||
    !isValidWorkspaceMatrix(value.matrixA) ||
    !isValidWorkspaceMatrix(value.matrixB)
  ) {
    return false;
  }
  return (
    isFiniteNumberArray(value.rhs) &&
    value.rhs.length === value.matrixA.length
  );
}

function isLegacySquareMatrix(value: unknown): value is Matrix {
  return (
    isValidWorkspaceMatrix(value) &&
    value.length >= 2 &&
    value.length === value[0]?.length
  );
}

function isStoredWorkspace(value: unknown): value is StoredWorkspaceV1 | StoredWorkspaceV2 {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2)) return false;
  if (value.version === 1) {
    return (
      isLegacySquareMatrix(value.matrixA) &&
      isLegacySquareMatrix(value.matrixB) &&
      value.matrixA.length === value.matrixB.length &&
      isFiniteNumberArray(value.rhs) &&
      value.rhs.length === value.matrixA.length
    );
  }
  return isValidWorkspaceData(value);
}

export function loadWorkspace(): WorkspaceLoadResult {
  try {
    const stored = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    const legacyStored =
      stored === null
        ? window.localStorage.getItem(LEGACY_WORKSPACE_STORAGE_KEY)
        : null;
    const serialized = stored ?? legacyStored;
    if (serialized === null) return { workspace: createDefaultWorkspace(), notice: null };

    const parsed: unknown = JSON.parse(serialized);
    if (!isStoredWorkspace(parsed)) {
      return {
        workspace: createDefaultWorkspace(),
        notice:
          'Gespeicherte Arbeitsdaten sind ungültig oder inkompatibel; Standardwerte wurden geladen.',
      };
    }

    const workspace = {
      matrixA: parsed.matrixA,
      matrixB: parsed.matrixB,
      rhs: parsed.rhs,
    };
    const notice = parsed.version === 1 ? saveWorkspace(workspace) : null;
    return { workspace, notice };
  } catch (error) {
    console.error('Could not restore the locally saved ZenithMath workspace.', error);
    return {
      workspace: createDefaultWorkspace(),
      notice: 'Der lokale Arbeitsstand konnte nicht gelesen werden; Standardwerte wurden geladen.',
    };
  }
}

export function saveWorkspace(workspace: WorkspaceState): string | null {
  if (!isValidWorkspaceData(workspace)) {
    return 'Ungültige Arbeitsdaten wurden nicht lokal gespeichert.';
  }
  const stored: StoredWorkspaceV2 = { version: 2, ...workspace };
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(stored));
    return null;
  } catch {
    return 'Automatisches lokales Speichern ist fehlgeschlagen; Änderungen bleiben nur temporär.';
  }
}

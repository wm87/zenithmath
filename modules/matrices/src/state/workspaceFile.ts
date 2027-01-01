import {
  isValidWorkspaceData,
  MAX_MATRIX_DIMENSION,
  MIN_MATRIX_DIMENSION,
  type WorkspaceState,
} from './workspacePersistence';

const WORKSPACE_FILE_FORMAT = 'matrixpro-zenith-workspace';
const WORKSPACE_FILE_VERSION = 1;
export const MAX_WORKSPACE_FILE_SIZE = 32 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function serializeWorkspaceFile(workspace: WorkspaceState): string {
  if (!isValidWorkspaceData(workspace)) {
    throw new Error('Ungültige Arbeitsdaten können nicht exportiert werden.');
  }
  return JSON.stringify(
    {
      format: WORKSPACE_FILE_FORMAT,
      version: WORKSPACE_FILE_VERSION,
      ...workspace,
    },
    null,
    2
  );
}

export function parseWorkspaceFile(contents: string): WorkspaceState {
  if (contents.length > MAX_WORKSPACE_FILE_SIZE) {
    throw new Error('Die JSON-Datei ist zu groß (maximal 32 KB).');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('Die Datei enthält kein gültiges JSON.', { cause: error });
    }
    throw error;
  }

  if (!isRecord(parsed)) {
    throw new Error('Die JSON-Datei muss ein ZenithMath-Matrizenarbeitsbereich sein.');
  }
  if (
    parsed.format !== WORKSPACE_FILE_FORMAT ||
    parsed.version !== WORKSPACE_FILE_VERSION
  ) {
    throw new Error('Dateiformat oder Version werden nicht unterstützt.');
  }
  if (!isValidWorkspaceData(parsed)) {
    throw new Error(
      `Matrizen müssen rechteckig sein, ${String(MIN_MATRIX_DIMENSION)}–${String(MAX_MATRIX_DIMENSION)} Zeilen und Spalten sowie ausschließlich endliche Zahlen enthalten; b muss so viele Einträge wie A Zeilen haben.`
    );
  }
  return {
    matrixA: parsed.matrixA,
    matrixB: parsed.matrixB,
    rhs: parsed.rhs,
  };
}

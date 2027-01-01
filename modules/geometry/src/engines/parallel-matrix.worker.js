import { multiplyRowRange } from './parallel-matrix-kernel.js';

self.onmessage = ({ data }) => {
  try {
    const result = multiplyRowRange(
      new Float64Array(data.left),
      new Float64Array(data.right),
      data.rows,
      data.inner,
      data.columns,
      data.startRow,
      data.endRow,
    );
    self.postMessage({
      jobId: data.jobId,
      workerIndex: data.workerIndex,
      startRow: data.startRow,
      endRow: data.endRow,
      buffer: result.buffer,
    }, [result.buffer]);
  } catch (error) {
    self.postMessage({
      jobId: data.jobId,
      workerIndex: data.workerIndex,
      error: error instanceof Error ? error.message : 'Worker-Matrixberechnung fehlgeschlagen.',
    });
  }
};

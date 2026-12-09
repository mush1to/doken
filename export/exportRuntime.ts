import type { ExportRequest } from './exportTypes';
import type { ExportOutcome, ExportProgress } from './exportService';
import { cancelExport as cancelNativeExport } from 'doken-export';
import { startExport as startExportService, subscribeProgress } from './exportService';

export type ExportRuntime = {
  start: (request: ExportRequest) => Promise<ExportOutcome>;
  cancel: (jobId: string) => void;
  subscribe: (handler: (progress: ExportProgress) => void) => { remove: () => void };
};

export const exportRuntime: ExportRuntime = {
  start: (request) => startExportService(request),
  cancel: (jobId) => {
    cancelNativeExport(jobId);
  },
  subscribe: (handler) => subscribeProgress(handler),
};

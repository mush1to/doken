import type { ExportRunRequest } from './exportTypes';
import type { ExportOutcome, ExportProgress } from './exportService';
import { cancelExport, subscribeExportProgress } from 'doken-export';
import { startExport as startExportService } from './exportService';

type ExportRuntime = {
  start: (
    request: ExportRunRequest,
    jobId: string,
    onNativeSubmit: () => void,
  ) => Promise<ExportOutcome>;
  cancel: (jobId: string) => void;
  subscribe: (handler: (progress: ExportProgress) => void) => { remove: () => void };
};

export const exportRuntime: ExportRuntime = {
  start: (request, jobId, onNativeSubmit) => startExportService(request, { jobId, onNativeSubmit }),
  cancel: cancelExport,
  subscribe: subscribeExportProgress,
};

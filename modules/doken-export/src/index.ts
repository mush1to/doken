import type {
  ClipFormatResult,
  ExportProgressEvent,
  ExportRequestInput,
  ExportResultEvent,
} from './NativeDokenExport';
import NativeDokenExport from './NativeDokenExport';

export type {
  ClipFormatResult,
  ExportClipInput,
  ExportOverlayInput,
  ExportProgressEvent,
  ExportRequestInput,
  ExportResultEvent,
} from './NativeDokenExport';

export function startExport(request: ExportRequestInput): Promise<ExportResultEvent> {
  if (NativeDokenExport == null) {
    throw new Error('doken-export is not linked.');
  }

  return NativeDokenExport.startExport(request);
}

export function cancelExport(jobId: string): void {
  NativeDokenExport?.cancelExport(jobId);
}

export function readClipFormat(path: string): Promise<ClipFormatResult> {
  if (NativeDokenExport == null) {
    throw new Error('doken-export is not linked.');
  }

  return NativeDokenExport.readClipFormat(path);
}

export function subscribeExportProgress(
  handler: (event: ExportProgressEvent) => void,
): { remove: () => void } {
  if (NativeDokenExport == null) {
    return { remove: () => undefined };
  }

  return NativeDokenExport.onExportProgress(handler);
}

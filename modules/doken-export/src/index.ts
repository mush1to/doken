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
  ExportLayoutInput,
  ExportOverlayInput,
  ExportProgressEvent,
  ExportRequestInput,
  ExportResultEvent,
} from './NativeDokenExport';

export function readClipFormats(paths: readonly string[]): Promise<readonly ClipFormatResult[]> {
  if (NativeDokenExport == null) {
    throw new Error('doken-export is not linked.');
  }

  return NativeDokenExport.readClipFormats([...paths]);
}

export function startExport(request: ExportRequestInput): Promise<ExportResultEvent> {
  if (NativeDokenExport == null) {
    throw new Error('doken-export is not linked.');
  }

  return NativeDokenExport.startExport(request);
}

export function cancelExport(jobId: string): void {
  NativeDokenExport?.cancelExport(jobId);
}

export function subscribeExportProgress(
  handler: (event: ExportProgressEvent) => void,
): { remove: () => void } {
  if (NativeDokenExport == null) {
    return { remove: () => undefined };
  }

  return NativeDokenExport.onExportProgress(handler);
}

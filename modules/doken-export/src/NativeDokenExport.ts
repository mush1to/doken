import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type ExportClipInput = {
  path: string;
  timeLabel: string;
  comment: string;
};

export type ExportOverlayInput = {
  timeFont: string;
  timeFontSize: number;
  commentFont: string;
  commentFontSize: number;
  textGap: number;
};

export type ExportRequestInput = {
  jobId: string;
  outputPath: string;
  partialPath: string;
  intermediatePath: string;
  width: number;
  height: number;
  fps: number;
  clips: ReadonlyArray<ExportClipInput>;
  overlay: ExportOverlayInput;
};

export type ClipFormatResult = {
  width: number;
  height: number;
  fps: number;
  fpsSource: string;
};

export type ExportProgressEvent = {
  jobId: string;
  percent: number;
  clipIndex: number;
  clipCount: number;
};

export type ExportResultEvent = {
  jobId: string;
  ok: boolean;
  reason: string;
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  resolutionFallback: string;
  encoderFallback: string;
};

export interface Spec extends TurboModule {
  startExport(request: ExportRequestInput): Promise<ExportResultEvent>;
  cancelExport(jobId: string): void;
  readClipFormat(path: string): Promise<ClipFormatResult>;
  readonly onExportProgress: CodegenTypes.EventEmitter<ExportProgressEvent>;
}

export default TurboModuleRegistry.get<Spec>('DokenExport');

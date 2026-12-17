import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type SaveFileRequest = {
  sourcePath: string;
  fileName: string;
  mimeType: string;
};

export type SaveFileResult = {
  status: string;
  uri: string;
  reason: string;
};

export interface Spec extends TurboModule {
  saveFile(request: SaveFileRequest): Promise<SaveFileResult>;
}

export default TurboModuleRegistry.get<Spec>('DokenSave');

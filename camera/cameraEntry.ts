import { getLocalDayId } from '../db/dates';
import type { CapturePermissionStatuses } from '../permissions';

export type CaptureAccess = 'granted' | 'requestable' | 'blocked' | 'unavailable';

export type CameraEntryFailure = Exclude<CaptureAccess, 'granted'>;

export type CameraEntryOutcome = 'entered' | CameraEntryFailure | 'dayFailed';

export type CameraEntryDeps = {
  readPermissions: () => Promise<CapturePermissionStatuses>;
  requestPermissions: () => Promise<CapturePermissionStatuses>;
  ensureDay: (dayId: string) => Promise<void>;
  navigateToCamera: () => void;
  now: () => Date;
};

export function resolveCaptureAccess(
  statuses: CapturePermissionStatuses,
): CaptureAccess {
  const values = [statuses.camera, statuses.microphone];

  if (values.every((status) => status === 'granted')) {
    return 'granted';
  }

  if (values.includes('blocked')) {
    return 'blocked';
  }

  if (values.includes('unavailable')) {
    return 'unavailable';
  }

  return 'requestable';
}

export async function enterCamera(deps: CameraEntryDeps): Promise<CameraEntryOutcome> {
  let access: CaptureAccess;

  try {
    access = resolveCaptureAccess(await deps.readPermissions());
  } catch {
    return 'unavailable';
  }

  if (access === 'requestable') {
    try {
      access = resolveCaptureAccess(await deps.requestPermissions());
    } catch {
      return 'requestable';
    }
  }

  if (access !== 'granted') {
    return access;
  }

  try {
    await deps.ensureDay(getLocalDayId(deps.now()));
  } catch {
    return 'dayFailed';
  }

  deps.navigateToCamera();

  return 'entered';
}

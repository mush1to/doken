export const CAMERA_START_FAILURE_MESSAGE = 'カメラを起動できませんでした';
export const CAMERA_RUNTIME_FAILURE_MESSAGE = 'カメラの動作が中断されました';
export const CAMERA_IN_USE_FAILURE_MESSAGE =
  'カメラを起動できませんでした（他のアプリがカメラを使用しています）';
export const CAMERA_DISABLED_FAILURE_MESSAGE =
  'カメラを起動できませんでした（カメラが無効になっています）';
export const CAMERA_ZOOM_FAILURE_MESSAGE = 'ズームを変更できませんでした';

const CAMERA_IN_USE_MESSAGE = /in use|busy|already open/i;
const CAMERA_DISABLED_MESSAGE = /disabled|policy/i;

export function describeCameraFailure(error: unknown, sessionReady: boolean): string {
  const message = readErrorMessage(error);

  if (CAMERA_IN_USE_MESSAGE.test(message)) {
    return CAMERA_IN_USE_FAILURE_MESSAGE;
  }

  if (CAMERA_DISABLED_MESSAGE.test(message)) {
    return CAMERA_DISABLED_FAILURE_MESSAGE;
  }

  if (sessionReady) {
    return CAMERA_RUNTIME_FAILURE_MESSAGE;
  }

  return CAMERA_START_FAILURE_MESSAGE;
}

function readErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return '';
}

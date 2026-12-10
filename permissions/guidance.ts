import { RECORDING_MAX_DURATION_SECONDS } from '../camera/recordingFormat';

export const CAPTURE_BLOCKED_TITLE = 'カメラとマイクを許可してください';
export const CAPTURE_BLOCKED_BODY =
  '端末の設定で doken のカメラとマイクへのアクセスを許可してください。';
export const CAPTURE_UNAVAILABLE_TITLE = 'この端末では撮影できません';
export const CAPTURE_UNAVAILABLE_BODY =
  'カメラまたはマイクを利用できないため、撮影画面を開けません。';
export const CAPTURE_PERMISSION_TITLE = 'カメラとマイクの許可が必要です';
export const CAPTURE_PERMISSION_HOME_BODY = '撮影にはカメラとマイクの両方へのアクセスが必要です。';
export const CAPTURE_PERMISSION_CAMERA_BODY =
  `撮影にはカメラとマイクの使用許可が必要です。${RECORDING_MAX_DURATION_SECONDS}秒のクリップを撮るために両方を許可してください。`;

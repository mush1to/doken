import { Platform } from 'react-native';
import {
  PERMISSIONS,
  check,
  checkNotifications,
  openSettings,
  request,
  requestNotifications,
  type Permission,
  type PermissionStatus,
} from 'react-native-permissions';

function cameraPermission(): Permission {
  return Platform.OS === 'ios' ? PERMISSIONS.IOS.CAMERA : PERMISSIONS.ANDROID.CAMERA;
}

function microphonePermission(): Permission {
  return Platform.OS === 'ios' ? PERMISSIONS.IOS.MICROPHONE : PERMISSIONS.ANDROID.RECORD_AUDIO;
}

export type CapturePermissionStatuses = {
  camera: PermissionStatus;
  microphone: PermissionStatus;
};

function getCameraPermissionStatus(): Promise<PermissionStatus> {
  return check(cameraPermission());
}

function requestCameraPermission(): Promise<PermissionStatus> {
  return request(cameraPermission());
}

function getMicrophonePermissionStatus(): Promise<PermissionStatus> {
  return check(microphonePermission());
}

function requestMicrophonePermission(): Promise<PermissionStatus> {
  return request(microphonePermission());
}

export async function getCapturePermissionStatuses(): Promise<CapturePermissionStatuses> {
  const [camera, microphone] = await Promise.all([
    getCameraPermissionStatus(),
    getMicrophonePermissionStatus(),
  ]);

  return { camera, microphone };
}

export async function requestCapturePermissionStatuses(): Promise<CapturePermissionStatuses> {
  const [camera, microphone] = await Promise.allSettled([
    requestCameraPermission(),
    requestMicrophonePermission(),
  ]);

  return {
    camera: camera.status === 'fulfilled' ? camera.value : 'denied',
    microphone: microphone.status === 'fulfilled' ? microphone.value : 'denied',
  };
}

export async function getNotificationPermissionStatus(): Promise<PermissionStatus> {
  const { status } = await checkNotifications();

  return status;
}

export async function requestNotificationPermission(): Promise<PermissionStatus> {
  const { status } = await requestNotifications();

  return status;
}

export function openNotificationSettings(): Promise<void> {
  return openSettings('notifications');
}

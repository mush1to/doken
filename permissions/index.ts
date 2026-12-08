import { Platform } from "react-native";
import {
  PERMISSIONS,
  check,
  checkNotifications,
  request,
  requestNotifications,
  type Permission,
  type PermissionStatus,
} from "react-native-permissions";

function cameraPermission(): Permission {
  return Platform.OS === "ios" ? PERMISSIONS.IOS.CAMERA : PERMISSIONS.ANDROID.CAMERA;
}

function microphonePermission(): Permission {
  return Platform.OS === "ios" ? PERMISSIONS.IOS.MICROPHONE : PERMISSIONS.ANDROID.RECORD_AUDIO;
}

export function getCameraPermissionStatus(): Promise<PermissionStatus> {
  return check(cameraPermission());
}

export function requestCameraPermission(): Promise<PermissionStatus> {
  return request(cameraPermission());
}

export function getMicrophonePermissionStatus(): Promise<PermissionStatus> {
  return check(microphonePermission());
}

export function requestMicrophonePermission(): Promise<PermissionStatus> {
  return request(microphonePermission());
}

export async function getNotificationPermissionStatus(): Promise<PermissionStatus> {
  const { status } = await checkNotifications();

  return status;
}

export async function requestNotificationPermission(): Promise<PermissionStatus> {
  const { status } = await requestNotifications();

  return status;
}

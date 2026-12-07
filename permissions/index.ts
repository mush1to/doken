import { Platform } from "react-native";
import notifyKit, { AuthorizationStatus } from "react-native-notify-kit";
import {
  PERMISSIONS,
  RESULTS,
  check,
  request,
  type Permission,
  type PermissionStatus,
} from "react-native-permissions";

export type PermissionState = "granted" | "denied" | "blocked" | "unavailable";

function cameraPermission(): Permission {
  return Platform.OS === "ios" ? PERMISSIONS.IOS.CAMERA : PERMISSIONS.ANDROID.CAMERA;
}

function microphonePermission(): Permission {
  return Platform.OS === "ios" ? PERMISSIONS.IOS.MICROPHONE : PERMISSIONS.ANDROID.RECORD_AUDIO;
}

function toPermissionState(status: PermissionStatus): PermissionState {
  switch (status) {
    case RESULTS.GRANTED:
    case RESULTS.LIMITED:
      return "granted";
    case RESULTS.BLOCKED:
      return "blocked";
    case RESULTS.UNAVAILABLE:
      return "unavailable";
    default:
      return "denied";
  }
}

function toNotificationPermissionState(status: AuthorizationStatus): PermissionState {
  switch (status) {
    case AuthorizationStatus.AUTHORIZED:
    case AuthorizationStatus.PROVISIONAL:
      return "granted";
    case AuthorizationStatus.DENIED:
      return "blocked";
    default:
      return "denied";
  }
}

export async function getCameraPermissionState(): Promise<PermissionState> {
  return toPermissionState(await check(cameraPermission()));
}

export async function requestCameraPermission(): Promise<PermissionState> {
  return toPermissionState(await request(cameraPermission()));
}

export async function getMicrophonePermissionState(): Promise<PermissionState> {
  return toPermissionState(await check(microphonePermission()));
}

export async function requestMicrophonePermission(): Promise<PermissionState> {
  return toPermissionState(await request(microphonePermission()));
}

export async function getNotificationPermissionState(): Promise<PermissionState> {
  const settings = await notifyKit.getNotificationSettings();

  return toNotificationPermissionState(settings.authorizationStatus);
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  const settings = await notifyKit.requestPermission();

  return toNotificationPermissionState(settings.authorizationStatus);
}

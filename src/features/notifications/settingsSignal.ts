import type { NotificationSettings } from '../../shared/types/settings';

type Listener = (settings: NotificationSettings) => void;

const listeners = new Set<Listener>();

export function subscribeNotificationSettingsChange(listener: Listener): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function emitNotificationSettingsChange(settings: NotificationSettings): void {
  listeners.forEach((listener) => {
    listener(settings);
  });
}

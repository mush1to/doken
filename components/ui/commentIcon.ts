import type { LucideIcon } from 'lucide-react-native';

import MessageSquare from 'lucide-react-native/icons/message-square';
import MessageSquareMore from 'lucide-react-native/icons/message-square-more';

export function hasComment(comment: string): boolean {
  return comment.trim().length > 0;
}

export function commentIcon(comment: string): LucideIcon {
  return hasComment(comment) ? MessageSquareMore : MessageSquare;
}

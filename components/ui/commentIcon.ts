import type { LucideIcon } from 'lucide-react-native';

import Ellipsis from 'lucide-react-native/icons/ellipsis';
import MessageSquare from 'lucide-react-native/icons/message-square';

export function commentIcon(comment: string): LucideIcon {
  return comment.trim().length > 0 ? Ellipsis : MessageSquare;
}

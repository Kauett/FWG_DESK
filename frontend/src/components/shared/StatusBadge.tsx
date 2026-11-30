import { Badge } from '@/components/ui/badge';
import { TICKET_STATUS_CONFIG } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { TicketStatus } from '@/types';

export interface StatusBadgeProps {
  status: TicketStatus;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({ status, showDot = true, className }: StatusBadgeProps) {
  const config = TICKET_STATUS_CONFIG[status] ?? {
    label: status,
    badgeClass: 'bg-secondary text-secondary-foreground border-border',
    dotClass: 'bg-muted-foreground',
  };

  return (
    <Badge variant="outline" className={cn(config.badgeClass, className)}>
      {showDot && (
        <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', config.dotClass)} />
      )}
      <span>{config.label}</span>
    </Badge>
  );
}

import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { TICKET_PRIORITY_CONFIG } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { TicketPriority } from '@/types';

export interface PriorityBadgeProps {
  priority: TicketPriority;
  showIcon?: boolean;
  className?: string;
}

const priorityIcons: Record<TicketPriority, typeof ArrowDown> = {
  [TicketPriority.LOW]: ArrowDown,
  [TicketPriority.MEDIUM]: ArrowRight,
  [TicketPriority.HIGH]: ArrowUp,
  [TicketPriority.URGENT]: AlertTriangle,
};

export function PriorityBadge({
  priority,
  showIcon = true,
  className,
}: PriorityBadgeProps) {
  const config = TICKET_PRIORITY_CONFIG[priority] ?? {
    label: priority,
    badgeClass: 'bg-secondary text-secondary-foreground border-border',
    dotClass: 'bg-muted-foreground',
  };
  const Icon = priorityIcons[priority] ?? ArrowRight;

  return (
    <Badge variant="outline" className={cn(config.badgeClass, className)}>
      {showIcon && <Icon className="h-3 w-3 shrink-0" />}
      <span>{config.label}</span>
    </Badge>
  );
}

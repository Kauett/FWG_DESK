import * as React from 'react';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/loading';
import { useMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import type { PaginationMeta } from '@/types';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell: (item: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
  hideOnMobile?: boolean;
  mobileLabel?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  keyExtractor: (item: T) => string;
  isLoading?: boolean;
  onRowClick?: (item: T) => void;
  renderMobileCard?: (item: T) => React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: LucideIcon;
  emptyAction?: React.ReactNode;
  pagination?: PaginationMeta;
  onPageChange?: (page: number) => void;
  className?: string;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  isLoading = false,
  onRowClick,
  renderMobileCard,
  emptyTitle = 'Nenhum registro encontrado',
  emptyDescription = 'Tente ajustar os filtros ou cadastrar um novo item.',
  emptyIcon,
  emptyAction,
  pagination,
  onPageChange,
  className,
}: DataTableProps<T>) {
  const isMobile = useMobile();

  if (isLoading) {
    return (
      <div className={cn('space-y-3', className)}>
        {Array.from({ length: 5 }).map((_, index) => (
          <Card key={index} className="p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-5 w-24" />
            </div>
            <Skeleton className="mt-2 h-4 w-3/4" />
          </Card>
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        className={className}
      />
    );
  }

  return (
    <div className={cn('space-y-4', className)}>
      {isMobile ? (
        <div className="space-y-3">
          {data.map((item) => {
            const key = keyExtractor(item);
            if (renderMobileCard) {
              return (
                <div
                  key={key}
                  onClick={() => onRowClick?.(item)}
                  className={cn(onRowClick && 'cursor-pointer')}
                >
                  {renderMobileCard(item)}
                </div>
              );
            }

            const visibleColumns = columns.filter((col) => !col.hideOnMobile);
            return (
              <Card
                key={key}
                onClick={() => onRowClick?.(item)}
                className={cn(
                  'p-4 transition-all',
                  onRowClick && 'cursor-pointer active:scale-[0.99] hover:border-primary/40',
                )}
              >
                <div className="space-y-2.5">
                  {visibleColumns.map((col, idx) => (
                    <div
                      key={col.key}
                      className={cn(
                        'flex items-start justify-between gap-3',
                        idx === 0 && 'border-b border-border pb-2',
                      )}
                    >
                      <span className="text-xs font-medium text-muted-foreground shrink-0">
                        {col.mobileLabel || col.header}
                      </span>
                      <div className="text-right text-sm text-foreground">{col.cell(item)}</div>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={cn(
                        'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground',
                        col.headerClassName,
                      )}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.map((item) => (
                  <tr
                    key={keyExtractor(item)}
                    onClick={() => onRowClick?.(item)}
                    className={cn(
                      'transition-colors hover:bg-muted/35',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={cn('px-4 py-3.5 align-middle text-foreground', col.className)}
                      >
                        {col.cell(item)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {pagination && pagination.total_pages > 1 && onPageChange && (
        <div className="flex flex-col items-center justify-between gap-3 pt-1 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            Página <span className="font-semibold text-foreground">{pagination.page}</span> de{' '}
            <span className="font-semibold text-foreground">{pagination.total_pages}</span> (
            {pagination.total} registros)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.total_pages}
              onClick={() => onPageChange(pagination.page + 1)}
            >
              Próxima
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

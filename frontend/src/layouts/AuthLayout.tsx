import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTheme } from '@/hooks/useTheme';

export interface AuthLayoutProps {
  children?: React.ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="relative flex min-h-dvh flex-col justify-between bg-background px-4 py-6 safe-top safe-bottom transition-theme sm:px-6">
      {/* Subtle ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-36 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl dark:bg-primary/15" />
        <div className="absolute -bottom-36 right-1/4 h-72 w-72 rounded-full bg-primary/5 blur-3xl dark:bg-primary/10" />
      </div>

      {/* Top Bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-md items-center justify-end">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          className="rounded-xl border border-border/60 bg-card/80 backdrop-blur-sm"
        >
          {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      {/* Centered Logo & Auth Card */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-md flex-col items-center py-6">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/logo.png"
            alt="FWG Tecnologia e Segurança"
            className="mb-3 h-16 w-auto max-w-[280px] object-contain rounded-lg drop-shadow"
          />
          <div className="flex items-center gap-1.5">
            <span className="text-xl font-bold tracking-tight text-foreground">
              FWG
            </span>
            <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
              Service Desk
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Gestão ágil de chamados e equipes em campo
          </p>
        </div>

        <Card className="w-full p-6 sm:p-7 shadow-xl shadow-black/[0.04] dark:shadow-black/30">
          {children || <Outlet />}
        </Card>
      </div>

      {/* Footer */}
      <footer className="relative z-10 text-center text-xs text-muted-foreground">
        &copy; {new Date().getFullYear()} FWG Service Desk. Todos os direitos reservados.
      </footer>
    </div>
  );
}

import { useState } from 'react';
import { LogOut, Settings, User, Menu, Search, Sun, Moon, Plus, Compass, Sparkles, RotateCcw } from 'lucide-react';
import { triggerGuidedTour, resetGuidedTour } from './onboarding/OnboardingTour';
import { useTheme } from 'next-themes';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import type { User as UserType } from '../types';
import NotificationBell from './NotificationBell';
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from './ui/sheet';
import { SidebarContent } from './Sidebar';
import { AppBreadcrumbs } from './common/AppBreadcrumbs';

interface NavbarProps {
  currentUser: UserType;
  currentPage: string;
  onLogout: () => void;
  onNavigate: (page: string) => void;
}

export function Navbar({ currentUser, currentPage, onLogout, onNavigate }: NavbarProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  const toggleTheme = () => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  const isAdmin = currentUser.role === 'Super Admin' || currentUser.role === 'Admin';

  return (
    <nav className="h-14 shrink-0 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 px-3 sm:px-4 md:px-6 flex items-center sticky top-0 z-30">
      <div className="flex w-full items-center justify-between gap-2 sm:gap-3 min-w-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* Mobile Menu Trigger */}
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" data-tour="mobile-menu" className="md:hidden -ml-1.5 h-9 w-9 shrink-0" aria-label="Open navigation menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-[82vw] max-w-72 bg-sidebar text-sidebar-foreground flex flex-col">
              <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
              <div className="h-14 px-4 border-b border-sidebar-border flex items-center">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 dark:bg-primary/20">
                    <img src="/Dark_Logo.png" alt="Logo" className="h-5 w-5 object-contain dark:invert" />
                  </div>
                  <span className="font-semibold text-foreground">Atelier Technologies</span>
                </div>
              </div>
              <SidebarContent
                currentPage={currentPage}
                userRole={currentUser.role}
                userDepartment={currentUser.department}
                onNavigate={onNavigate}
                onClose={() => setIsMobileMenuOpen(false)}
              />
            </SheetContent>
          </Sheet>

          {/* Mobile Brand */}
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2 md:hidden"
          >
            <img src="/Dark_Logo.png" alt="Logo" className="h-6 w-6 object-contain dark:invert" />
            <span className="text-primary font-bold text-base">Atelier</span>
          </button>

          {/* Desktop Route Breadcrumbs */}
          <div className="hidden md:flex items-center min-w-0">
            <AppBreadcrumbs className="mb-0" showOnRoot />
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2.5 shrink-0">
          {isAdmin && (
            <>
              <Button
                size="sm"
                data-tour="quick-create"
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold shadow-xs"
                onClick={() => onNavigate('/tasks?new=1')}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Task</span>
              </Button>
              <Button
                size="icon"
                className="sm:hidden h-8 w-8 shadow-xs"
                aria-label="Create new task"
                onClick={() => onNavigate('/tasks?new=1')}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </>
          )}

          <Button
            variant="outline"
            size="sm"
            data-tour="command-search"
            className="hidden sm:flex items-center gap-2 h-8 text-xs text-muted-foreground bg-muted/40 hover:bg-muted border-border"
            onClick={() =>
              window.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })
              )
            }
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search...</span>
            <kbd className="rounded bg-background border border-border px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
              Ctrl K
            </kbd>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="sm:hidden text-muted-foreground"
            aria-label="Open command search"
            onClick={() =>
              window.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })
              )
            }
          >
            <Search className="h-4 w-4" />
          </Button>

          {/* Theme Toggle (Desktop/Tablet header; moved into My Account on mobile) */}
          <Button
            variant="ghost"
            size="icon"
            data-tour="theme-toggle"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="hidden sm:inline-flex text-muted-foreground hover:text-foreground"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </Button>

          {/* Notifications */}
          <div data-tour="notifications">
            <NotificationBell onNavigate={onNavigate} />
          </div>

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" data-tour="user-menu" className="flex items-center gap-2.5 h-10 px-2 md:px-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-xs">
                  {(currentUser.username || 'U').slice(0, 2).toUpperCase()}
                </div>
                <div className="text-left hidden md:block">
                  <p className="text-sm font-medium leading-tight text-foreground">{currentUser.username}</p>
                  <p className="text-xs leading-tight text-muted-foreground">{currentUser.role}</p>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={12} className="w-56">
              <DropdownMenuLabel>My Account</DropdownMenuLabel>
              <div className="md:hidden px-2 py-1 text-xs text-muted-foreground truncate">
                {currentUser.username} ({currentUser.role})
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onNavigate('profile')}>
                <User className="mr-2 h-4 w-4" />
                Profile
              </DropdownMenuItem>
              <div className="sm:hidden">
                <DropdownMenuItem onClick={toggleTheme}>
                  {resolvedTheme === 'dark' ? (
                    <Sun className="mr-2 h-4 w-4 text-amber-500" />
                  ) : (
                    <Moon className="mr-2 h-4 w-4 text-indigo-500" />
                  )}
                  {resolvedTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </DropdownMenuItem>
              </div>
              {/* Desktop hover submenu for Guided Tour */}
              <div className="hidden sm:block">
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Compass className="mr-2 h-4 w-4" />
                    <span>Guided Tour</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-52">
                    <DropdownMenuItem onClick={() => triggerGuidedTour('dashboard')}>
                      <Compass className="mr-2 h-4 w-4 text-primary" />
                      Start Full Tour
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => triggerGuidedTour('current')}>
                      <Sparkles className="mr-2 h-4 w-4 text-indigo-500" />
                      Tour Current Page
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => resetGuidedTour(false)}>
                      <RotateCcw className="mr-2 h-4 w-4 text-muted-foreground" />
                      Re-enable All Page Tips
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </div>
              {/* Mobile touch-friendly inline Guided Tour items */}
              <div className="sm:hidden">
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold py-1">
                  Guided Tour
                </DropdownMenuLabel>
                <DropdownMenuItem onClick={() => triggerGuidedTour('current')}>
                  <Sparkles className="mr-2 h-4 w-4 text-indigo-500" />
                  Tour Current Page
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => triggerGuidedTour('dashboard')}>
                  <Compass className="mr-2 h-4 w-4 text-primary" />
                  Start Full Tour
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => resetGuidedTour(false)}>
                  <RotateCcw className="mr-2 h-4 w-4 text-muted-foreground" />
                  Re-enable Page Tips
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </div>
              <DropdownMenuItem onClick={() => onNavigate('settings')}>
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onLogout} className="text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </nav>
  );
}

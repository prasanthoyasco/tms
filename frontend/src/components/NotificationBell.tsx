import React from 'react';
import { Bell, Trash2 } from 'lucide-react';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Badge } from './ui/badge';
import { useNotification } from '../context/NotificationContext';
import { AppNotification } from '../types/notification';

interface NotificationBellProps {
  onNavigate?: (page: string) => void;
}

const NotificationBell = ({ onNavigate }: NotificationBellProps) => {
  const { notifications, unreadCount, markAsRead, markAllAsRead, deleteNotification, refresh } = useNotification();

  const handleItemClick = (n: AppNotification) => {
    if (!n.is_read) markAsRead(n.id);
    if (onNavigate) {
      if (n.title?.toLowerCase().includes('payslip')) {
        onNavigate('my-payslips');
      } else if (n.type && n.type.includes('TASK')) {
        onNavigate('tasks');
      }
    }
  };

  return (
    <DropdownMenu onOpenChange={(open: boolean) => open && refresh()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-9 w-9" aria-label="Notifications">
          <Bell className="h-4 w-4 sm:h-5 sm:w-5" />
          {unreadCount > 0 && (
            <Badge
              className="absolute -right-0.5 -top-0.5 h-4 min-w-4 sm:h-5 sm:min-w-5 rounded-full px-1 flex items-center justify-center bg-rose-500 hover:bg-rose-600 text-white border-none text-[10px]"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={12} className="w-[calc(100vw-1.5rem)] max-w-80">
        <div className="flex items-center justify-between px-3 py-2 bg-muted/40">
          <DropdownMenuLabel className="p-0 text-sm font-semibold">Notifications</DropdownMenuLabel>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto p-1 text-xs text-primary hover:text-primary hover:bg-primary/10"
              onClick={(e) => {
                e.preventDefault();
                markAllAsRead();
              }}
            >
              Mark all read
            </Button>
          )}
        </div>
        <DropdownMenuSeparator />
        <div className="max-h-[60dvh] sm:max-h-96 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No notifications</div>
          ) : (
            notifications.map(n => (
              <DropdownMenuItem
                key={n.id}
                className={`flex flex-col items-start gap-2 p-3 cursor-pointer ${!n.is_read ? 'bg-primary/5' : ''}`}
                onClick={() => handleItemClick(n)}
              >
                <div className="flex w-full justify-between items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm break-words ${!n.is_read ? 'font-semibold text-foreground' : 'text-foreground/80'}`}>
                      {n.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-snug break-words">
                      {n.message}
                    </p>
                  </div>
                  {!n.is_read && <div className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1.5" />}
                </div>
                <div className="flex w-full justify-between items-center mt-1">
                  <span className="text-[10px] text-muted-foreground">{new Date(n.createdAt).toLocaleString()}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNotification(n.id);
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </DropdownMenuItem>
            )))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default NotificationBell;

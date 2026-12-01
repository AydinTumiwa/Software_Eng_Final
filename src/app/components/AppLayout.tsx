import React, { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { Button } from './ui/button';
import { Avatar, AvatarFallback } from './ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Bell, FlaskConical, LogOut, Menu, Settings } from 'lucide-react';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from './ui/sheet';
import { MobileNav } from './MobileNav';
import { toast } from 'sonner';
import { ThemeToggle } from './ThemeToggle';
import { APP_NAME, ROLE_LABELS } from '@shared/config';
import type { Notification } from '@shared/types';
import { useAuth, useUser } from '../auth/AuthContext';
import { api } from '../api/client';
import { NAV_SECTIONS, isVisible } from '../navigation';
import { formatTimestamp, initials } from '../utils/format';

const NOTIFICATION_POLL_MS = 60_000;

// ---------------------------------------------------------------------------
// DESIGN: the frame around every page after sign-in.
//   - Top bar: logo and name on the left; dark mode button, bell and your
//     name on the right.
//   - Left menu (computers and tablets), or a slide-out menu plus a bottom
//     bar (MobileNav.tsx) on phones.
//   - The page itself in the middle (<Outlet />).
//
// How to read the class names (Tailwind CSS):
//   - Sizes go up in 4px steps: h-16 = 64px tall, p-4 = 16px padding,
//     gap-2 = 8px between items, w-64 = 256px wide.
//   - Colours are names from src/styles/theme.css: bg-primary = blue fill,
//     text-muted-foreground = grey text, bg-card = white.
//   - A prefix means "only from this screen width up": sm: 640px,
//     md: 768px, lg: 1024px, xl: 1280px. So `hidden md:block` is hidden on
//     phones and shown on bigger screens.
//   - hover: applies while the mouse is over it; print: applies when printing.
// ---------------------------------------------------------------------------
export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, can } = useAuth();
  const user = useUser();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    const load = () => api.notifications.list().then(setNotifications).catch(() => undefined);
    load();
    const timer = setInterval(load, NOTIFICATION_POLL_MS);
    return () => clearInterval(timer);
  }, [location.pathname]);

  const handleNotificationClick = (notification: Notification) => {
    setNotificationOpen(false);
    setNotifications((prev) => prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n)));
    api.notifications.markRead(notification.id).catch(() => undefined);
    if (notification.link) navigate(notification.link);
  };

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    api.notifications.markRead().catch(() => undefined);
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out');
    navigate('/login', { replace: true });
  };

  const sections = NAV_SECTIONS.map((s) => ({ ...s, items: s.items.filter((i) => isVisible(i, can)) })).filter(
    (s) => s.items.length,
  );
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // DESIGN: one item in the menu. The page you are on is filled blue with
  // white text (bg-primary text-primary-foreground); the others turn light
  // grey when the mouse is over them (hover:bg-muted). gap-3 = space between
  // icon and label, py-2.5 = how tall each item is, rounded-lg = corners.
  const navButton = (path: string, label: string, icon: React.ReactNode, onItemClick?: () => void) => {
    const isActive = location.pathname === path;
    return (
      <button
        key={path}
        onClick={() => {
          navigate(path);
          onItemClick?.();
        }}
        className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors whitespace-nowrap ${
          isActive ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'
        }`}
      >
        {icon}
        <span className="truncate">{label}</span>
      </button>
    );
  };

  // DESIGN: the list of menu items, in groups. The order, labels and icons
  // come from NAV_SECTIONS in navigation.tsx. space-y-4 = 16px between groups,
  // space-y-1 = 4px between items.
  const NavLinks = ({ onItemClick }: { onItemClick?: () => void }) => (
    <div className="space-y-4">
      {sections.map((section, index) => (
        <nav key={index} className="space-y-1">
          {/* DESIGN: small grey capital heading above a group, e.g. "LAB MANAGEMENT". */}
          {section.title && (
            <p className="px-4 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{section.title}</p>
          )}
          {section.items.map((item) => navButton(item.path, item.label, <item.icon className="h-5 w-5" />, onItemClick))}
        </nav>
      ))}

      {/* DESIGN: a line (border-t) separates these two items from the menu.
          Sign out is red (text-destructive) with a light red hover. */}
      <div className="border-t pt-3 space-y-1">
        {navButton('/app/profile', 'Profile & password', <Settings className="h-5 w-5" />, onItemClick)}
        <button
          onClick={() => {
            handleLogout();
            onItemClick?.();
          }}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors whitespace-nowrap text-destructive hover:bg-destructive/10"
        >
          <LogOut className="h-5 w-5" />
          <span className="truncate">Sign out</span>
        </button>
      </div>
    </div>
  );

  // DESIGN: the logo in the top bar (also at the top of the phone menu).
  // It is the flask icon from the Lucide icon set plus the site name
  // (APP_NAME in shared/config.ts), both in blue (text-primary).
  //   - Move it: add ml-2 (right), -ml-2 (left), mt-1 (down) to the className.
  //   - Space between icon and name: gap-2 (8px).
  //   - Text size: text-lg on phones, text-xl from 640px up. font-bold = bold.
  //   - Icon size: h-6 w-6 = 24px.
  //   - Different icon: pick one at lucide.dev and replace FlaskConical here
  //     and in the import at the top. The sign-in page has its own copy
  //     (LoginPage.tsx).
  //   - Image instead: <img src="/image/your-logo.png" alt="" className="h-6 w-auto" />
  //     with the file in public/image/.
  const Logo = () => (
    <span className="flex items-center gap-2 whitespace-nowrap text-lg sm:text-xl font-bold text-primary">
      <FlaskConical className="h-6 w-6" />
      {APP_NAME}
    </span>
  );

  return (
    <div className="min-h-screen bg-background pb-16 md:pb-0 print:pb-0 print:bg-white">
      {/* DESIGN: top bar. sticky top-0 keeps it at the top while the page
          scrolls. bg-card/95 + backdrop-blur = white, slightly see-through,
          blurring what scrolls under it. border-b = thin line underneath.
          h-16 = 64px tall; px-4 / md:px-6 = space at the left and right edges.
          justify-between pushes the logo left and the buttons right. */}
      <header className="print:hidden sticky top-0 z-50 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 isolate">
        <div className="flex h-16 items-center justify-between px-4 md:px-6">
          <div className="flex items-center gap-4">
            {/* DESIGN: phones only (md:hidden). The ☰ button slides the menu in
                from the left (side="left"), 288px wide (w-72). */}
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild className="md:hidden">
                <Button variant="ghost" size="sm" aria-label="Open menu">
                  <Menu className="h-6 w-6" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 overflow-y-auto">
                <div className="flex h-16 items-center px-6 border-b">
                  <SheetTitle asChild>
                    <div>
                      <Logo />
                    </div>
                  </SheetTitle>
                </div>
                <div className="p-4">
                  <NavLinks onItemClick={() => setMobileMenuOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>

            {/* DESIGN: clicking the logo goes back to the Dashboard. */}
            <button onClick={() => navigate('/app/dashboard')}>
              <Logo />
            </button>
          </div>

          {/* DESIGN: right side of the top bar: dark mode button, bell, and
              your avatar and name, 8px apart (gap-2). */}
          <div className="relative z-10 flex items-center gap-2">
            <ThemeToggle />
            <DropdownMenu open={notificationOpen} onOpenChange={setNotificationOpen}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="relative" aria-label="Notifications">
                  <Bell className="h-5 w-5" />
                  {/* DESIGN: red circle with the number of unread notifications,
                      placed over the bell's top-right corner (absolute -top-1 -right-1). */}
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-destructive text-white text-xs flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              {/* DESIGN: the notifications list, 320px wide (w-80), lined up with
                  the bell's right edge (align="end"). It scrolls after 384px
                  (max-h-96). Unread ones have a light blue background
                  (bg-primary/5) and a blue dot. */}
              <DropdownMenuContent align="end" className="w-80">
                <div className="px-4 py-3 border-b flex items-center justify-between">
                  <h3 className="font-semibold text-base">Notifications</h3>
                  {unreadCount > 0 && (
                    <Button variant="link" size="sm" className="h-auto p-0 text-sm" onClick={markAllRead}>
                      Mark all read
                    </Button>
                  )}
                </div>
                <div className="max-h-96 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-muted-foreground">
                      <Bell className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">No notifications</p>
                    </div>
                  ) : (
                    notifications.map((notification) => (
                      <div
                        key={notification.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleNotificationClick(notification)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            handleNotificationClick(notification);
                          }
                        }}
                        className={`px-4 py-3 border-b hover:bg-muted cursor-pointer ${!notification.isRead ? 'bg-primary/5' : ''}`}
                      >
                        <div className="flex items-start justify-between mb-1">
                          <h4 className="text-sm font-medium">{notification.title}</h4>
                          {!notification.isRead && <div className="h-2 w-2 rounded-full bg-primary mt-1 shrink-0" />}
                        </div>
                        <p className="text-sm text-muted-foreground">{notification.message}</p>
                        <p className="text-xs text-muted-foreground mt-1">{formatTimestamp(notification.createdAt)}</p>
                      </div>
                    ))
                  )}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* DESIGN: your initials in a 32px blue circle (h-8 w-8 bg-primary).
                Your name and role next to it are hidden on phones
                (hidden md:flex) to save space. Clicking opens Profile. */}
            <Button variant="ghost" className="gap-2" onClick={() => navigate('/app/profile')}>
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary text-primary-foreground">{initials(user.name)}</AvatarFallback>
              </Avatar>
              <span className="hidden md:flex flex-col items-start leading-tight">
                <span className="text-sm">{user.name}</span>
                <span className="text-xs text-muted-foreground font-normal">{ROLE_LABELS[user.role]}</span>
              </span>
            </Button>
          </div>
        </div>
      </header>

      {/* The page is rendered once; the sidebar is hidden on phones. */}
      <div className="md:flex">
        {/* DESIGN: left menu. 256px wide (w-64), white (bg-card) with a line on
            its right (border-r). Hidden on phones (hidden md:block). sticky
            top-16 keeps it in place under the 64px top bar while the page
            scrolls; it scrolls on its own if the menu is taller than the screen. */}
        <aside className="print:hidden hidden md:block w-64 shrink-0 border-r bg-card sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          <div className="p-4">
            <NavLinks />
          </div>
        </aside>
        {/* DESIGN: the page content. flex-1 fills the rest of the width. The
            space around it grows with the screen: 16px on phones (p-4), 24px
            on tablets (md:p-6), 32px on computers (lg:p-8). */}
        <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 print:p-0">
          <Outlet />
        </main>
      </div>

      {/* DESIGN: bottom bar on phones (see MobileNav.tsx). pb-16 on the outer
          box above leaves room for it so it doesn't cover the page. */}
      <MobileNav />
    </div>
  );
}

import { ReactNode, useMemo, useState, useEffect } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { NAV, type NavItem } from "@/lib/nav-config";
import { useAuth } from "@/hooks/use-auth";
import { useBranding } from "@/hooks/use-branding";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  Menu, LogOut, Search, User as UserIcon, ChevronDown, ChevronRight,
  PanelLeftClose, PanelLeftOpen, Settings2,
} from "lucide-react";
import { NotificationBell } from "@/components/notification-bell";
import { OverdueBell } from "@/components/alerts/OverdueBell";
import { CommandPalette } from "@/components/command-palette";
import { AnnouncementsBanner } from "@/components/announcements-banner";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { CopilotLauncher } from "@/components/ai/CopilotLauncher";
import type { AppRole } from "@/hooks/use-auth";
import { canAccess } from "@/lib/route-access";
import { useCompanySetup, isRouteModuleEnabled, type ModuleKey } from "@/lib/company-modules";

const COLLAPSED_KEY = "ses.sidebar.collapsed";
const OPEN_GROUP_KEY = "ses.sidebar.openGroup";

function filterByAccess(
  items: NavItem[],
  roles: AppRole[],
  overrides: { route_key: string; allowed: boolean }[],
  modules: ModuleKey[] | null,
): NavItem[] {
  const out: NavItem[] = [];
  for (const it of items) {
    const visible = canAccess(it.to, roles, overrides) && isRouteModuleEnabled(it.to, modules);
    const children = it.children ? filterByAccess(it.children, roles, overrides, modules) : undefined;
    if (!visible && (!children || children.length === 0)) continue;
    out.push({ ...it, children });
  }
  return out;
}

function useNavGroups(
  roles: AppRole[],
  overrides: { route_key: string; allowed: boolean }[],
  modules: ModuleKey[] | null,
) {
  return useMemo(() => {
    return NAV.map((g) => ({ ...g, items: filterByAccess(g.items, roles, overrides, modules) }))
      .filter((g) => g.items.length > 0);
  }, [roles, overrides, modules]);
}

function matchSearch(item: NavItem, q: string): NavItem | null {
  if (!q) return item;
  const self = item.label.toLowerCase().includes(q);
  const kids = (item.children ?? [])
    .map((c) => matchSearch(c, q))
    .filter((c): c is NavItem => c !== null);
  if (self || kids.length) return { ...item, children: kids.length ? kids : item.children };
  return null;
}

function isActiveExact(path: string, to: string) {
  return path === to || (to !== "/dashboard" && path.startsWith(to + "/"));
}

function NavLeaf({ item, depth, collapsed, onNavigate, path }: {
  item: NavItem; depth: number; collapsed: boolean; onNavigate?: () => void; path: string;
}) {
  const Icon = item.icon;
  const active = isActiveExact(path, item.to);

  const link = (
    <Link
      to={item.to}
      onClick={onNavigate}
      className={cn(
        "group relative flex items-center gap-3 rounded-md text-sm font-medium transition-all",
        collapsed ? "mx-1.5 justify-center px-0 py-2.5" : "mx-2 px-3 py-2",
        depth > 0 && !collapsed && "ml-6 py-1.5 text-[13px] font-normal",
        active
          ? "bg-primary/15 text-primary-foreground"
          : "text-sidebar-foreground/80 hover:bg-white/5 hover:text-sidebar-foreground",
      )}
    >
      {/* Red left accent bar for active items */}
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-primary" />
      )}
      <Icon className={cn("shrink-0", depth > 0 ? "h-3.5 w-3.5" : "h-[18px] w-[18px]", active && "text-primary")} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" className="font-medium">{item.label}</TooltipContent>
      </Tooltip>
    );
  }
  return link;
}

function NavBranch({ item, collapsed, onNavigate, path, openItems, toggleItem }: {
  item: NavItem; collapsed: boolean; onNavigate?: () => void; path: string;
  openItems: Set<string>; toggleItem: (key: string) => void;
}) {
  const Icon = item.icon;
  const hasChildren = !!item.children?.length;
  const childActive = !!item.children?.some((c) => isActiveExact(path, c.to));
  const selfActive = isActiveExact(path, item.to);
  const active = selfActive || childActive;
  const isOpen = collapsed ? false : (openItems.has(item.to) || childActive || selfActive);

  if (!hasChildren) {
    return <NavLeaf item={item} depth={0} collapsed={collapsed} onNavigate={onNavigate} path={path} />;
  }

  const parentRow = (
    <div className={cn(
      "group relative flex items-center rounded-md text-sm font-medium transition-all",
      collapsed ? "mx-1.5 justify-center" : "mx-2",
      active
        ? "bg-primary/15 text-sidebar-foreground"
        : "text-sidebar-foreground/80 hover:bg-white/5 hover:text-sidebar-foreground",
    )}>
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-primary" />
      )}
      <Link
        to={item.to}
        onClick={onNavigate}
        className={cn("flex items-center gap-3 flex-1 min-w-0", collapsed ? "justify-center px-0 py-2.5" : "px-3 py-2")}
      >
        <Icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-primary")} />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
      {!collapsed && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); toggleItem(item.to); }}
          aria-label={isOpen ? "Collapse section" : "Expand section"}
          className="px-2 py-2 text-sidebar-foreground/50 hover:text-sidebar-foreground"
        >
          <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-90")} />
        </button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col">
      {collapsed ? (
        <Tooltip delayDuration={100}>
          <TooltipTrigger asChild>{parentRow}</TooltipTrigger>
          <TooltipContent side="right" className="font-medium">{item.label}</TooltipContent>
        </Tooltip>
      ) : parentRow}
      {isOpen && !collapsed && (
        <div className="flex flex-col gap-0.5 mt-0.5 mb-1.5">
          {item.children!.map((c) => (
            <NavLeaf key={c.to} item={c} depth={1} collapsed={collapsed} onNavigate={onNavigate} path={path} />
          ))}
        </div>
      )}
    </div>
  );
}

function NavList({
  collapsed, search, openGroup, setOpenGroup, openItems, toggleItem, onNavigate,
}: {
  collapsed: boolean;
  search: string;
  openGroup: string | null;
  setOpenGroup: (next: string | null) => void;
  openItems: Set<string>;
  toggleItem: (key: string) => void;
  onNavigate?: () => void;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { roles, routeOverrides } = useAuth();
  const { enabled_modules } = useCompanySetup();
  const groups = useNavGroups(roles, routeOverrides, enabled_modules);
  const q = search.trim().toLowerCase();

  const activeGroupLabel = useMemo(() => {
    for (const g of groups) {
      const hit = g.items.some((it) =>
        isActiveExact(path, it.to) || (it.children ?? []).some((c) => isActiveExact(path, c.to)),
      );
      if (hit) return g.label;
    }
    return null;
  }, [groups, path]);

  const effectiveOpen = q !== "" ? "__all__" : (openGroup ?? activeGroupLabel);

  return (
    <nav className="flex flex-col gap-0.5 py-2">
      {groups.map((group, idx) => {
        const items = q
          ? group.items.map((it) => matchSearch(it, q)).filter((it): it is NavItem => it !== null)
          : group.items;
        if (items.length === 0) return null;
        const open = collapsed || effectiveOpen === "__all__" || effectiveOpen === group.label;

        return (
          <div key={group.label} className="flex flex-col">
            {collapsed ? (
              idx > 0 && <div className="mx-3 my-1.5 border-t border-white/5" />
            ) : (
              <button
                type="button"
                onClick={() => setOpenGroup(open && openGroup === group.label ? null : group.label)}
                className="flex items-center justify-between mx-3 mt-4 mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-sidebar-foreground/45 hover:text-sidebar-foreground/70 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <span className="h-[2px] w-3 rounded bg-primary/70" />
                  {group.label}
                </span>
                <ChevronDown className={cn("h-3 w-3 transition-transform opacity-60", open ? "" : "-rotate-90")} />
              </button>
            )}
            {open && (
              <div className="flex flex-col gap-0.5">
                {items.map((item) => (
                  <NavBranch
                    key={item.to}
                    item={item}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                    path={path}
                    openItems={openItems}
                    toggleItem={toggleItem}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  const brand = useBranding();
  return (
    <Link to="/dashboard" className={cn(
      "flex items-center gap-3 h-16 shrink-0 border-b border-white/5",
      collapsed ? "justify-center px-2" : "px-4",
    )}>
      <div className={cn(
        "grid shrink-0 place-items-center rounded-lg bg-white p-1 ring-1 ring-white/20 shadow-sm",
        collapsed ? "h-9 w-9" : "h-10 w-10",
      )}>
        <img src={brand.logo_url} alt={brand.app_name} className="h-full w-full object-contain" />
      </div>
      {!collapsed && (
        <div className="leading-tight min-w-0">
          <p className="text-sm font-bold truncate text-sidebar-foreground">{brand.app_name}</p>
          <p className="text-[10.5px] text-sidebar-foreground/60 truncate">{brand.tagline}</p>
        </div>
      )}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, roles, signOut, user } = useAuth();
  const nav = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [openItems, setOpenItems] = useState<Set<string>>(new Set());
  const toggleItem = (key: string) => setOpenItems((s) => {
    const next = new Set(s);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  useEffect(() => {
    try {
      const c = localStorage.getItem(COLLAPSED_KEY);
      if (c) setCollapsed(c === "1");
      const g = localStorage.getItem(OPEN_GROUP_KEY);
      if (g) setOpenGroup(g === "null" ? null : g);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { try { localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0"); } catch {} }, [collapsed]);
  useEffect(() => { try { localStorage.setItem(OPEN_GROUP_KEY, openGroup ?? "null"); } catch {} }, [openGroup]);

  const initials = (profile?.full_name || user?.email || "?")
    .split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  const primaryRole = roles[0]?.replace(/_/g, " ") || "employee";

  return (
    <TooltipProvider delayDuration={200}>
    <div className="min-h-screen flex bg-background w-full">
      {/* Desktop sidebar */}
      <aside className={cn(
        "hidden md:flex shrink-0 flex-col border-r border-white/5 bg-sidebar transition-[width] duration-200 ease-out",
        collapsed ? "w-[68px]" : "w-[260px]",
      )}>
        <Brand collapsed={collapsed} />
        {!collapsed && (
          <div className="px-3 py-2.5 border-b border-white/5">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-sidebar-foreground/40" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search menu…"
                className="h-8 pl-8 bg-white/5 border-white/10 text-sidebar-foreground placeholder:text-sidebar-foreground/40 focus-visible:ring-primary/40"
              />
            </div>
          </div>
        )}
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <NavList
            collapsed={collapsed}
            search={search}
            openGroup={openGroup}
            setOpenGroup={setOpenGroup}
            openItems={openItems}
            toggleItem={toggleItem}
          />
        </div>
        <div className="border-t border-white/5 p-2">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className={cn(
              "w-full flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-sidebar-foreground/70 hover:bg-white/5 hover:text-sidebar-foreground transition-colors",
              collapsed && "justify-center px-0",
            )}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : (<><PanelLeftClose className="h-4 w-4" /><span>Collapse</span></>)}
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 backdrop-blur-xl px-3 md:px-5">
          {/* Mobile menu */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-[280px] bg-sidebar border-white/5">
              <Brand collapsed={false} />
              <div className="px-3 py-2.5 border-b border-white/5">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-sidebar-foreground/40" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search menu…"
                    className="h-8 pl-8 bg-white/5 border-white/10 text-sidebar-foreground placeholder:text-sidebar-foreground/40"
                  />
                </div>
              </div>
              <div className="overflow-y-auto h-[calc(100vh-7.5rem)]">
                <NavList
                  collapsed={false}
                  search={search}
                  openGroup={openGroup}
                  setOpenGroup={setOpenGroup}
                  openItems={openItems}
                  toggleItem={toggleItem}
                  onNavigate={() => setMobileOpen(false)}
                />
              </div>
            </SheetContent>
          </Sheet>

          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, ctrlKey: true }));
            }}
            className="hidden md:flex items-center gap-2 text-sm text-muted-foreground rounded-md border bg-muted/30 hover:bg-muted/60 hover:border-primary/30 transition-colors px-3 py-1.5 w-[300px]"
            title="Search (Cmd/Ctrl + K)"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 text-left">Search anything…</span>
            <kbd className="hidden lg:inline-flex h-5 select-none items-center gap-1 rounded border bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
              <span className="text-xs">⌘</span>K
            </kbd>
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <OverdueBell />
            <NotificationBell />
            <div className="hidden md:block h-6 w-px bg-border mx-1" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2.5 px-2 h-10">
                  <Avatar className="h-8 w-8 ring-2 ring-primary/20"><AvatarFallback className="text-xs bg-primary/10 text-primary font-semibold">{initials}</AvatarFallback></Avatar>
                  <div className="hidden sm:block text-left leading-tight">
                    <p className="text-xs font-semibold">{profile?.full_name || user?.email}</p>
                    <p className="text-[10px] text-muted-foreground capitalize">{primaryRole}</p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>
                  <div className="font-semibold text-sm">{profile?.full_name}</div>
                  <div className="text-xs text-muted-foreground font-normal">{user?.email}</div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {roles.map((r) => <Badge key={r} variant="secondary" className="text-[10px]">{r.replace(/_/g, " ")}</Badge>)}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => nav({ to: "/profile" })}>
                  <UserIcon className="h-4 w-4 mr-2" /> My profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => nav({ to: "/notifications" })}>
                  <Settings2 className="h-4 w-4 mr-2" /> Preferences
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await signOut(); nav({ to: "/login" }); }} className="text-destructive focus:text-destructive">
                  <LogOut className="h-4 w-4 mr-2" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <AnnouncementsBanner />
        <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-x-hidden pb-20 md:pb-8">{children}</main>
      </div>

      <MobileBottomNav onMore={() => setMobileOpen(true)} />
      <CommandPalette />
      <CopilotLauncher />
    </div>
    </TooltipProvider>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

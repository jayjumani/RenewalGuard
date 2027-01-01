"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import {
  Bell,
  Building2,
  CalendarClock,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronsUpDown,
  Command,
  History,
  Layers,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { Workspace } from "@/server/subscriptions";
import type { Subscription } from "@/lib/model";
import { sections, type Section } from "@/lib/navigation";
import { matchesSearch } from "@/lib/metrics";
import { dueLabel } from "@/lib/format";
import { Empty, VendorLogo } from "./common";
import { Dashboard } from "./dashboard";
import { SubscriptionTable } from "./subscription-table";
import { SubscriptionDialog, type EditorState } from "./subscription-dialog";
import { ActivityList, Departments, Reports, SettingsPanel } from "./workspace-pages";

const nav = [
  ["", LayoutDashboard],
  ["subscriptions", Layers],
  ["renewals", CalendarClock],
  ["departments", Building2],
  ["reports", ChartNoAxesColumn],
  ["activity", History],
  ["settings", Settings],
] as const;

function GlobalSearch({
  data,
  view,
  close,
}: {
  data: Workspace;
  view: (s: Subscription) => void;
  close: () => void;
}) {
  const [term, setTerm] = useState("");
  const found = data.subscriptions.filter((s) => matchesSearch(s, term));
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent className="search-dialog p-0 gap-0 overflow-hidden" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Search subscriptions</DialogTitle>
        <label className="flex items-center px-5 h-15 border-b gap-3 text-muted-foreground">
          <Search size={18} />
          <input
            aria-label="Search subscriptions"
            autoFocus
            className="flex-1 outline-none mr-6 min-w-0 text-foreground"
            placeholder="Search subscriptions..."
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && found[0] && !e.nativeEvent.isComposing) {
                e.preventDefault();
                view(found[0]);
              }
            }}
          />
        </label>
        <div className="max-h-[50dvh] overflow-y-auto p-2">
          {found.map((s) => (
            <button
              className="flex gap-3 w-full items-center p-2 hover:bg-accent rounded-md text-left"
              key={s.id}
              onClick={() => view(s)}
            >
              <VendorLogo name={s.name} />
              <span className="truncate font-medium">{s.name}</span>
              <span className="ml-auto text-muted-foreground text-xs truncate">{s.category}</span>
            </button>
          ))}
          {!found.length && <Empty>No subscriptions found</Empty>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Application({
  data,
  section,
  initialCollapsed,
}: {
  data: Workspace;
  section: Section;
  initialCollapsed: boolean;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const {
    profile,
    overview: { renewals },
  } = data;
  const router = useRouter();
  // Pick up writes from MCP and other tabs without disturbing an open form.
  useEffect(() => {
    if ((editor && editor.mode !== "view") || section === "settings") return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const interval = window.setInterval(refresh, 3000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [editor, router, section]);
  const viewed = editor?.mode === "view"
    ? data.subscriptions.find((item) => item.id === editor.item.id)
    : undefined;
  const dialog = editor?.mode === "view" ? viewed && { ...editor, item: viewed } : editor;
  const view = (item: Subscription) => {
    setSearch(false);
    setEditor({ mode: "view", item });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!document.querySelector('[role="dialog"]')) setSearch(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const navigation = (
    <>
      <div className="brand">
        <Link href="/" onClick={() => setMobile(false)} aria-label="RenewalGuard overview">
          <Image unoptimized src="/icon.svg" width={32} height={34} alt="" />
          <span>RenewalGuard</span>
        </Link>
        <Button
          className="mobile-only"
          size="icon-sm"
          variant="ghost"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        >
          <X />
        </Button>
      </div>
      <nav aria-label="Main navigation">
        <p>Workspace</p>
        {nav.map(([key, Icon]) => (
          <Link
            key={key}
            title={sections[key][0]}
            aria-label={sections[key][0]}
            href={"/" + key}
            aria-current={key === section ? "page" : undefined}
            onClick={() => setMobile(false)}
          >
            <Icon size={19} strokeWidth={1.85} />
            <span>{sections[key][0]}</span>
            {key === "renewals" && renewals.upcoming.length > 0 && <b>{renewals.upcoming.length}</b>}
          </Link>
        ))}
      </nav>
      <DropdownMenu>
        <DropdownMenuTrigger className="workspace-switch" aria-label="Workspace menu">
          <span className="workspace-mark">
            <svg viewBox="0 0 28 28" width="23" fill="white" aria-hidden>
              <path d="M2 22 12 5h4L6 22zm7 0L17.6 7.6l2 3.6L13.3 22zm7 0 5-8.3 4.9 8.3z" />
            </svg>
          </span>
          <span className="min-w-0 text-left">
            <strong>{profile.workspace}</strong>
            <small>Workspace</small>
          </span>
          <ChevronsUpDown className="ml-auto text-muted-foreground" size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-52">
          <DropdownMenuLabel className="truncate">{profile.workspace}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => router.push("/departments")}>
            <Building2 />
            Departments
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => router.push("/settings")}>
            <Settings />
            Workspace settings
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
  return (
    <div className={"application" + (collapsed ? " collapsed" : "")}>
      <aside className="rail">{navigation}</aside>
      <Dialog open={mobile} onOpenChange={setMobile}>
        <DialogContent
          showCloseButton={false}
          className="rail mobile-rail top-0 left-0 translate-x-0 translate-y-0"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          {navigation}
        </DialogContent>
      </Dialog>
      <div className="workspace">
        <header className="topbar">
          <Button
            variant="ghost"
            className="mobile-only"
            aria-label="Open navigation"
            size="icon-sm"
            onClick={() => setMobile(true)}
          >
            <Menu className="size-5" />
          </Button>
          <Button
            variant="ghost"
            className="desktop-only"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            size="icon-sm"
            onClick={() => {
              document.cookie =
                "rg-sidebar=" + (collapsed ? "open" : "collapsed") + "; path=/; SameSite=Lax";
              setCollapsed(!collapsed);
            }}
          >
            <PanelLeft className="size-[18px]" />
          </Button>
          <div className="separator" />
          <button
            className="search-button"
            onClick={() => setSearch(true)}
            aria-label="Search subscriptions"
          >
            <Search size={18} />
            <span>Search subscriptions...</span>
            <kbd>
              <Command size={12} /> K
            </kbd>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger className="bell" aria-label="Renewal notifications">
              <Bell size={20} />
              {renewals.upcoming.length > 0 && <i />}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={12} className="w-76 max-w-[90vw]">
              <DropdownMenuLabel>Renewals in the next 30 days</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {renewals.upcoming.slice(0, 5).map((s) => (
                <DropdownMenuItem key={s.id} onSelect={() => view(s)}>
                  <VendorLogo name={s.name} />
                  <span className="truncate">{s.name}</span>
                  <small className="text-muted-foreground ml-auto shrink-0">
                    {dueLabel(s.renewalDate, data.today)}
                  </small>
                </DropdownMenuItem>
              ))}
              {!renewals.upcoming.length && <Empty>No upcoming renewals</Empty>}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => router.push("/renewals")}>
                View all renewals
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="separator" />
          <DropdownMenu>
            <DropdownMenuTrigger className="profile" aria-label="Profile menu">
              <span className="avatar">
                {profile.fullName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((s) => s[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <span>{profile.fullName}</span>
              <ChevronDown size={15} />
            </DropdownMenuTrigger>
            <DropdownMenuContent sideOffset={10} align="end" className="w-55">
              <DropdownMenuLabel className="truncate">
                {profile.fullName}
                <span className="block font-normal text-xs text-muted-foreground truncate">
                  {profile.email}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => router.push("/settings")}>
                <Settings />
                Profile settings
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push("/activity")}>
                <History />
                Activity history
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main>
          <header className="page-head">
            <div>
              <h1>{sections[section][0]}</h1>
              <p>{sections[section][1]}</p>
            </div>
            {["", "subscriptions", "renewals"].includes(section) && (
              <Button size="lg" className="add-button" onClick={() => setEditor({ mode: "create" })}>
                <Plus className="size-[18px]" />
                Add subscription
              </Button>
            )}
          </header>
          {section === "" && <Dashboard data={data} view={view} />}
          {(section === "subscriptions" || section === "renewals") && (
            <SubscriptionTable
              data={data}
              renewalsOnly={section === "renewals"}
              view={view}
              open={setEditor}
            />
          )}
          {section === "departments" && <Departments data={data} />}
          {section === "activity" && (
            <section className="panel">
              <ActivityList data={data} />
            </section>
          )}
          {section === "reports" && <Reports data={data} />}
          {section === "settings" && <SettingsPanel profile={profile} />}
        </main>
      </div>
      {search && <GlobalSearch data={data} close={() => setSearch(false)} view={view} />}
      {dialog && <SubscriptionDialog state={dialog} change={setEditor} data={data} />}
    </div>
  );
}

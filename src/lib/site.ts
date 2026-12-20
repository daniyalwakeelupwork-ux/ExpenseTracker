import {
  Bell,
  ChartColumnBig,
  LayoutDashboard,
  PiggyBank,
  ReceiptText,
  Settings,
  Tags,
  type LucideIcon,
} from "lucide-react";

export const siteConfig = {
  name: "EXPENSE TRACKER",
  tagline: "Expense monitoring and budgeting",
  description:
    "Track spending, organise categories, set budgets and understand where your money goes.",
} as const;

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

/** Main links in the website header for signed-in members. */
export const memberNav: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Expenses", href: "/expenses", icon: ReceiptText },
  { label: "Categories", href: "/categories", icon: Tags },
  { label: "Budgets", href: "/budgets", icon: PiggyBank },
  { label: "Reports", href: "/reports", icon: ChartColumnBig },
];

/** Account links (account menu, mobile menu and footer). */
export const accountNav: NavItem[] = [
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Settings", href: "/settings", icon: Settings },
];

/** Public website section links. */
export const publicNav = [
  { label: "Features", href: "/#features" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Security", href: "/#security" },
];

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

import { navigationVariant } from "@/lib/navigation-variant";
import { SidebarGrouped } from "./sidebar-grouped";
import { SidebarLegacy, type SidebarProps } from "./sidebar-legacy";

export function Sidebar(props: SidebarProps) {
  return navigationVariant === "legacy" ? <SidebarLegacy {...props} /> : <SidebarGrouped {...props} />;
}

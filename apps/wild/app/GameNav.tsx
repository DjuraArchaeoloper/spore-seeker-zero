"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icons";

const pages = [
  { path: "/", label: "Explore", icon: "compass" },
  { path: "/species", label: "Field Guide", icon: "map" },
  { path: "/collection", label: "My Journal", icon: "collection" },
  { path: "/expeditions", label: "Expeditions", icon: "laurel" },
] as const;

export function GameNav() {
  const pathname = usePathname();
  const activePath = pathname === "/sanctuary" ? "/collection" : pathname;
  return <nav className="game-nav" aria-label="Main navigation">
    {pages.map(({ path, label, icon }) => <Link key={path} href={path}
      aria-current={(activePath === path || (path !== "/" && activePath.startsWith(path + "/"))) ? "page" : undefined}>
      <Icon name={icon} size={17} /><span>{label}</span>
    </Link>)}
  </nav>;
}

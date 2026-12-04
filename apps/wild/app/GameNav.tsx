"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icons";

const pages = [
  { path: "/", label: "Explore", icon: "compass" },
  { path: "/species", label: "Field Guide", icon: "map" },
  { path: "/collection", label: "My Journal", icon: "collection" },
] as const;

export function GameNav() {
  const pathname = usePathname();
  return <nav className="game-nav" aria-label="Main navigation">
    {pages.map(({ path, label, icon }) => <Link key={path} href={path}
      aria-current={(pathname === path || (path !== "/" && pathname.startsWith(path + "/"))) ? "page" : undefined}>
      <Icon name={icon} size={17} /><span>{label}</span>
    </Link>)}
  </nav>;
}

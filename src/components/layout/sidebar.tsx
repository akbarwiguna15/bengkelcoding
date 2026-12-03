"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  badge?: number;
}

interface SidebarProps {
  items: NavItem[];
  role: "siswa" | "guru";
}

export function Sidebar({ items, role }: SidebarProps) {
  const pathname = usePathname();

  return (
    <nav
      className={cn(
        "bg-paper flex",
        "flex-row items-center gap-2 px-3 py-2 border-b border-line",
        "min-[1120px]:flex-col min-[1120px]:items-stretch",
        "min-[1120px]:w-[210px] min-[1120px]:flex-none",
        "min-[1120px]:border-b-0 min-[1120px]:border-r",
        "min-[1120px]:py-[18px] min-[1120px]:px-3.5 min-[1120px]:gap-1"
      )}
    >
      <div
        className={cn(
          "font-mono font-semibold text-pcb tracking-tight leading-none",
          "text-[13px]",
          "min-[1120px]:text-[15px] min-[1120px]:mb-4 min-[1120px]:px-2.5"
        )}
      >
        bengkel<span className="text-text-dim font-normal">kode</span>
      </div>

      {items.map((item) => {
        const isActive = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "text-[13px] no-underline text-text-dim transition-all duration-100 whitespace-nowrap",
              "py-1 px-2.5 rounded",
              isActive && "text-text-primary font-medium bg-paper-dim",
              "min-[1120px]:block min-[1120px]:w-full min-[1120px]:text-left",
              "min-[1120px]:px-2.5 min-[1120px]:py-[7px] min-[1120px]:rounded-none",
              "min-[1120px]:border-l-[2.5px] min-[1120px]:border-l-transparent",
              isActive && "min-[1120px]:border-l-pcb"
            )}
          >
            {item.label}
            {item.badge != null && item.badge > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-amber text-white text-[10px] font-bold px-[5px] ml-1 align-middle animate-pulse-slow">
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}

      <div className="flex-1" />

      <div className="flex gap-1 min-[1120px]:pt-3 min-[1120px]:border-t min-[1120px]:border-line">
        <Link
          href="/siswa/dashboard"
          className={cn(
            "text-center text-[11.5px] font-medium no-underline py-1.5 border border-line",
            "px-3 min-[1120px]:flex-1 min-[1120px]:px-0",
            role === "siswa"
              ? "bg-ink text-white border-ink"
              : "bg-white text-text-primary"
          )}
        >
          Siswa
        </Link>
        <Link
          href="/guru/kelas"
          className={cn(
            "text-center text-[11.5px] font-medium no-underline py-1.5 border border-line",
            "px-3 min-[1120px]:flex-1 min-[1120px]:px-0",
            role === "guru"
              ? "bg-ink text-white border-ink"
              : "bg-white text-text-primary"
          )}
        >
          Guru
        </Link>
      </div>
    </nav>
  );
}

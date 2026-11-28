import React from "react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  href?: string;
  accent?: "emerald" | "indigo";
  className?: string;
}

export function BrandLogo({
  href = "/",
  className,
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <Image
        src="/icon.jpg"
        alt="شعار ميزان"
        width={36}
        height={36}
        className="h-9 w-9 rounded-xl object-cover shadow-sm"
      />
      <div className="flex flex-col">
        <span className="text-lg font-bold leading-none text-slate-900">
          ميزان
        </span>
        <span className="mt-0.5 text-[11px] font-medium text-slate-400">
          محاسبة ومخزون
        </span>
      </div>
    </Link>
  );
}

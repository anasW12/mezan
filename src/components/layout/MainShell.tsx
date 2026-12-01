"use client";

import React, { useState } from "react";
import { Header } from "@/components/layout/Header";
import { MobileNav } from "@/components/layout/MobileNav";
import { Sidebar } from "@/components/layout/Sidebar";

interface MainShellProps {
  children: React.ReactNode;
  userName: string;
  userEmail: string;
  companyName: string;
  isAdmin: boolean;
}

export function MainShell({
  children,
  userName,
  userEmail,
  companyName,
  isAdmin,
}: MainShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="bg-calm-canvas flex min-h-screen print:block print:bg-white print:bg-none">
      <Sidebar />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:ps-64 print:min-h-0 print:ps-0">
        <Header
          onOpenMobileMenu={() => setDrawerOpen(true)}
          userName={userName}
          userEmail={userEmail}
          companyName={companyName}
          isAdmin={isAdmin}
        />
        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-3.5 py-4 pb-24 sm:p-6 lg:pb-8 print:m-0 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
      <MobileNav
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
        companyName={companyName}
      />
    </div>
  );
}

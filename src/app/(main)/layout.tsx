import React from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  getCachedCompanyLayoutMeta,
  invalidateCompanyMeta,
} from "@/lib/company-cache";
import { prisma } from "@/lib/prisma";
import { isSubscriptionExpired } from "@/lib/subscription";
import { MainShell } from "@/components/layout/MainShell";

export default async function MainAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  let companyName = "شركتي";
  if (session.user.companyId) {
    const company = await getCachedCompanyLayoutMeta(session.user.companyId);

    if (!company) {
      redirect("/login");
    }

    const expired = isSubscriptionExpired(company.planStatus, company.trialEndsAt);
    if (company.planStatus === "TRIAL" && expired) {
      await prisma.company.update({
        where: { id: company.id },
        data: { planStatus: "EXPIRED" },
      });
      invalidateCompanyMeta(company.id);
      redirect("/expired");
    }

    if (expired) {
      redirect("/expired");
    }

    companyName = company.name;
  }

  return (
    <MainShell
      userName={session.user.name}
      userEmail={session.user.email}
      companyName={companyName}
      isAdmin={session.user.role === "PLATFORM_ADMIN"}
    >
      {children}
    </MainShell>
  );
}

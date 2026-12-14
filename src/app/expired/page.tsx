import React from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSubscriptionExpired } from "@/lib/subscription";
import { ExpiredClient } from "@/components/auth/ExpiredClient";

export default async function ExpiredPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  let companyName = "شركتك";
  if (session.user.companyId) {
    const company = await prisma.company.findUnique({
      where: { id: session.user.companyId },
      select: { name: true, planStatus: true, trialEndsAt: true },
    });

    if (company) {
      companyName = company.name;
      const expiredInDb = isSubscriptionExpired(
        company.planStatus,
        company.trialEndsAt
      );
      if (!expiredInDb) {
        const sessionOutOfSync =
          session.user.planStatus !== company.planStatus ||
          session.user.trialEndsAt !== company.trialEndsAt.toISOString();
        if (sessionOutOfSync) {
          return <ExpiredClient companyName={companyName} autoSync />;
        }
        redirect("/dashboard");
      }
    }
  }

  return <ExpiredClient companyName={companyName} />;
}

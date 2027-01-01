"use client";

import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { MetaAdsManager } from "@/components/dashboard/meta/MetaAdsManager";

export default function MetaAdsPage() {
  return (
    <DashboardLayout>
      <MetaAdsManager />
    </DashboardLayout>
  );
}

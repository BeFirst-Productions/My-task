"use client";

import { useParams } from "next/navigation";
import { LoginPortalView } from "@/components/auth/LoginPortalView";

export default function OrganisationLoginPage() {
  const params = useParams();
  const slug = typeof params?.slug === "string" ? params.slug : "";

  return <LoginPortalView forcedSubdomain={slug} />;
}

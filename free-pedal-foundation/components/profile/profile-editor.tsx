"use client";

import { useRouter } from "next/navigation";
import { RiderProfileForm, type ProfileFormSubmission } from "@/components/profile/rider-profile-form";
import { apiRequest } from "@/lib/client/api";
import type { RiderProfile } from "@/lib/types";

export function ProfileEditor({ profile }: { profile: RiderProfile }) {
  const router = useRouter();

  async function save(values: ProfileFormSubmission) {
    await apiRequest("/api/profile/me", {
      method: "PATCH",
      body: JSON.stringify(values),
    });
    router.refresh();
  }

  return (
    <RiderProfileForm
      mode="user"
      initialProfile={profile}
      submitLabel="Guardar cambios"
      onSubmit={save}
    />
  );
}

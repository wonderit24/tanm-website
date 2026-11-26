"use client";

import { useParams } from "next/navigation";
import { Alert } from "@/components/ui";
import { ResourceManager } from "@/components/ResourceManager";
import { ENTITY_SPECS } from "@/lib/admin-schemas";

export default function AdminContentPage() {
  const { entity } = useParams<{ entity: string }>();
  const spec = ENTITY_SPECS[entity];
  if (!spec) return <Alert kind="error">Unknown content type.</Alert>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{spec.title}</h1>
      <ResourceManager key={spec.key} spec={spec} />
    </div>
  );
}

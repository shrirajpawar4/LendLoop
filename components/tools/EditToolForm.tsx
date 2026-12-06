"use client";

import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/ErrorState";
import { ToolForm } from "./ToolForm";

export function EditToolForm() {
  const { id } = useParams<{ id: string }>();
  const toolId = id as Id<"tools">;
  const router = useRouter();
  const tool = useQuery(api.tools.get, { toolId });
  const me = useQuery(api.users.me);
  const update = useMutation(api.tools.update);

  if (tool === undefined || me === undefined) return <Skeleton className="h-96 w-full" />;
  if (!tool.isOwner && me?.role !== "admin") {
    return <ErrorState title="Not authorized" message="You can only edit tools you own." />;
  }

  return (
    <ToolForm
      initial={{
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
      }}
      submitLabel="Save changes"
      existingPhotoUrl={tool.photoUrl}
      cancelHref={`/tools/${toolId}`}
      onSubmit={async (values) => {
        const { photoId, removePhoto, ...fields } = values;
        await update({
          toolId,
          ...fields,
          ...(photoId ? { photoId } : {}),
          ...(removePhoto ? { removePhoto: true } : {}),
        });
        router.push(`/tools/${toolId}`);
      }}
    />
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ToolForm } from "./ToolForm";

export function NewToolForm() {
  const router = useRouter();
  const create = useMutation(api.tools.create);
  return (
    <ToolForm
      submitLabel="List tool"
      cancelHref="/dashboard"
      onSubmit={async (values) => {
        const id = await create({
          name: values.name,
          category: values.category,
          condition: values.condition,
          description: values.description,
          ...(values.photoId ? { photoId: values.photoId } : {}),
        });
        router.push(`/tools/${id}`);
      }}
    />
  );
}

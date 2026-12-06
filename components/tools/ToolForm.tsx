"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { appConfig } from "@/config/app.config";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { InlineError } from "@/components/ui/ErrorState";
import { useAction } from "@/lib/useAction";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  CONDITION_LABELS,
  LIMITS,
  type Category,
  type Condition,
} from "@/lib/labels";

export type ToolFormValues = {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  /** Set when a new photo was uploaded. */
  photoId?: Id<"_storage">;
  /** Edit only: true when the existing photo should be removed (and no new one chosen). */
  removePhoto: boolean;
};

const MAX_MB = Math.round(appConfig.photos.maxBytes / (1024 * 1024));
const ALLOWED: readonly string[] = appConfig.photos.allowedTypes;

export function ToolForm({
  initial,
  existingPhotoUrl,
  submitLabel,
  cancelHref,
  onSubmit,
}: {
  initial?: Omit<ToolFormValues, "photoId" | "removePhoto">;
  existingPhotoUrl?: string | null;
  submitLabel: string;
  cancelHref: string;
  onSubmit: (values: ToolFormValues) => Promise<unknown>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "power_tools");
  const [condition, setCondition] = useState<Condition>(initial?.condition ?? "good");
  const [description, setDescription] = useState(initial?.description ?? "");
  const { busy, error, run } = useAction();
  const generateUploadUrl = useMutation(api.tools.generatePhotoUploadUrl);
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const previewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  function choose(f: File | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = f ? URL.createObjectURL(f) : null;
    setPreview(previewRef.current);
    setFile(f);
  }

  function onPick(f: File | null) {
    setFileError(null);
    if (!f) return choose(null);
    if (!ALLOWED.includes(f.type)) {
      setFileError("Choose a JPEG, PNG or WebP image.");
    } else if (f.size > appConfig.photos.maxBytes) {
      setFileError(`That image is larger than ${MAX_MB} MB.`);
    } else {
      choose(f);
      setRemovePhoto(false);
      return;
    }
    if (fileInput.current) fileInput.current.value = "";
    choose(null);
  }

  async function uploadPhoto(f: File): Promise<Id<"_storage">> {
    setUploading(true);
    try {
      const url = await generateUploadUrl();
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": f.type }, body: f });
      if (!res.ok) throw new Error("Photo upload failed. Please try again.");
      const json = (await res.json()) as { storageId: Id<"_storage"> };
      return json.storageId;
    } finally {
      setUploading(false);
    }
  }

  const shownPhoto = preview ?? (removePhoto ? null : (existingPhotoUrl ?? null));

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const photoId = file ? await uploadPhoto(file) : undefined;
          await onSubmit({
            name,
            category,
            condition,
            description,
            ...(photoId ? { photoId } : {}),
            removePhoto: removePhoto && !file,
          });
        });
      }}
    >
      <Field label="Name">
        {(p) => (
          <Input
            {...p}
            required
            minLength={LIMITS.toolNameMin}
            maxLength={LIMITS.toolNameMax}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Cordless drill"
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category">
          {(p) => (
            <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Condition">
          {(p) => (
            <Select {...p} value={condition} onChange={(e) => setCondition(e.target.value as Condition)}>
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {CONDITION_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field
        label="Description"
        hint={`${description.length}/${LIMITS.descriptionMax} - mention accessories, batteries, or how you'd like it returned.`}
      >
        {(p) => (
          <Textarea
            {...p}
            rows={5}
            maxLength={LIMITS.descriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </Field>
      <Field label="Photo" hint={`Optional. JPEG, PNG or WebP, up to ${MAX_MB} MB.`}>
        {(p) => (
          <div className="space-y-3">
            {shownPhoto && (
              // eslint-disable-next-line @next/next/no-img-element -- local blob / Convex URL preview
              <img
                src={shownPhoto}
                alt="Tool photo preview"
                className="aspect-[4/3] w-full max-w-xs rounded-lg border border-line object-cover"
              />
            )}
            <input
              {...p}
              ref={fileInput}
              type="file"
              accept={appConfig.photos.allowedTypes.join(",")}
              disabled={busy}
              onChange={(e) => onPick(e.target.files?.[0] ?? null)}
              className="block text-sm text-muted file:mr-3 file:rounded-md file:border file:border-line file:bg-panel file:px-3 file:py-1.5 file:text-sm file:text-ink"
            />
            {(file || (existingPhotoUrl && !removePhoto)) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  choose(null);
                  setFileError(null);
                  if (fileInput.current) fileInput.current.value = "";
                  if (!file) setRemovePhoto(true);
                }}
              >
                {file ? "Discard new photo" : "Remove photo"}
              </Button>
            )}
            {uploading && <p className="text-sm text-muted">Uploading photo...</p>}
            <InlineError message={fileError} />
          </div>
        )}
      </Field>
      <InlineError message={error} />
      <div className="flex gap-2">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
        <Link href={cancelHref} className={buttonClasses("secondary")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { ImagePlus, Replace, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { appConfig } from "@/config/app.config";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { InlineError } from "@/components/ui/ErrorState";
import { checkToolFields, fieldForServerMessage, type ToolFieldErrors } from "@/lib/toolForm";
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
import { ToolCardPreview } from "./ToolCard";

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
  const formRef = useRef<HTMLFormElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ToolFieldErrors>({});
  const [focusTick, setFocusTick] = useState(0);
  const photoLabelId = useId();
  const photoHintId = useId();
  const photoErrorId = useId();

  const previewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  // After a failed submit, move focus to the first invalid field and scroll it into view.
  useEffect(() => {
    if (focusTick === 0) return;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    first?.focus();
    first?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focusTick]);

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

  function clearPhoto() {
    choose(null);
    setFileError(null);
    if (fileInput.current) fileInput.current.value = "";
    if (!file) setRemovePhoto(true);
  }

  const shownPhoto = preview ?? (removePhoto ? null : (existingPhotoUrl ?? null));

  // A server message that names a field is shown on that field; anything else stays form-level.
  const serverField = error ? fieldForServerMessage(error) : null;
  const nameError = fieldErrors.name ?? (serverField === "name" ? error : null);
  const descriptionError = fieldErrors.description ?? (serverField === "description" ? error : null);
  const photoError = fileError ?? (serverField === "photo" ? error : null);
  const formError = serverField === null ? error : null;

  const dropClasses = dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-panel hover:bg-sunken";

  return (
    <form
      ref={formRef}
      noValidate
      className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12"
      onSubmit={(e) => {
        e.preventDefault();
        const errors = checkToolFields({ name, description });
        setFieldErrors(errors);
        if (errors.name || errors.description || fileError) {
          setFocusTick((n) => n + 1);
          return;
        }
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
        }).then((ok) => {
          // A server error that names a field marks it invalid; move focus there.
          if (!ok) setFocusTick((n) => n + 1);
        });
      }}
    >
      <div className="space-y-5">
        <Field label="Name" error={nameError}>
          {(p) => (
            <Input
              {...p}
              required
              maxLength={LIMITS.toolNameMax}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((f) => ({ ...f, name: undefined }));
              }}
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
          hint="Mention accessories, batteries, or how you'd like it returned."
          counter={`${description.length}/${LIMITS.descriptionMax}`}
          error={descriptionError}
        >
          {(p) => (
            <Textarea
              {...p}
              rows={5}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (fieldErrors.description) setFieldErrors((f) => ({ ...f, description: undefined }));
              }}
            />
          )}
        </Field>

        <div className="space-y-1.5">
          <span id={photoLabelId} className="block text-small font-medium">
            Photo <span className="font-normal text-muted">(optional)</span>
          </span>
          <div
            className="rounded-lg focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (busy) return;
              onPick(e.dataTransfer.files?.[0] ?? null);
            }}
          >
            <input
              ref={fileInput}
              id={`${photoLabelId}-input`}
              type="file"
              className="sr-only"
              accept={appConfig.photos.allowedTypes.join(",")}
              disabled={busy}
              aria-labelledby={photoLabelId}
              aria-describedby={`${photoHintId}${photoError ? ` ${photoErrorId}` : ""}`}
              aria-invalid={photoError ? true : undefined}
              onChange={(e) => onPick(e.target.files?.[0] ?? null)}
            />
            {shownPhoto ? (
              <div className={`flex flex-col gap-4 rounded-lg border p-3 sm:flex-row sm:items-center ${dropClasses}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob / Convex URL preview */}
                <img
                  src={shownPhoto}
                  alt="Tool photo preview"
                  className="aspect-[4/3] w-full rounded-md border border-line object-cover sm:w-44"
                />
                <div className="flex flex-wrap gap-2">
                  <label
                    htmlFor={`${photoLabelId}-input`}
                    className={`${buttonClasses("secondary", "sm")} cursor-pointer`}
                  >
                    <Replace className="h-4 w-4" aria-hidden="true" />
                    Replace photo
                  </label>
                  <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={clearPhoto}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {file ? "Discard new photo" : "Remove photo"}
                  </Button>
                </div>
              </div>
            ) : (
              <label
                htmlFor={`${photoLabelId}-input`}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center ${dropClasses}`}
              >
                <ImagePlus className="h-7 w-7 text-accent-ink" aria-hidden="true" />
                <span className="text-small font-medium">
                  <span className="hidden sm:inline">Drag a photo here, or </span>
                  <span className="text-accent-ink underline underline-offset-2">choose a photo</span>
                </span>
              </label>
            )}
          </div>
          <p id={photoHintId} className="text-[0.8125rem] text-muted">
            JPEG, PNG or WebP, up to {MAX_MB} MB. A clear, well-lit photo helps neighbors recognise it.
          </p>
          {uploading && (
            <p role="status" className="text-small text-muted">
              Uploading photo...
            </p>
          )}
          {photoError && (
            <p id={photoErrorId} role="alert" className="text-small font-medium text-danger-ink">
              {photoError}
            </p>
          )}
        </div>

        <InlineError message={formError} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Link href={cancelHref} className={buttonClasses("secondary")}>
            Cancel
          </Link>
          <Button type="submit" loading={busy}>
            {submitLabel}
          </Button>
        </div>
      </div>

      <aside className="hidden lg:block" aria-label="Preview">
        <div className="sticky top-20">
          <p className="mb-2 text-small font-medium text-muted">How it will look</p>
          <ToolCardPreview
            name={name.trim() || "Your tool name"}
            category={category}
            condition={condition}
            available
            photoUrl={shownPhoto}
          />
        </div>
      </aside>
    </form>
  );
}

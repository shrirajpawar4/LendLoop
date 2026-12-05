"use client";

import { useState } from "react";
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
};

export function ToolForm({
  initial,
  submitLabel,
  cancelHref,
  onSubmit,
}: {
  initial?: ToolFormValues;
  submitLabel: string;
  cancelHref: string;
  onSubmit: (values: ToolFormValues) => Promise<unknown>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<Category>(initial?.category ?? "power_tools");
  const [condition, setCondition] = useState<Condition>(initial?.condition ?? "good");
  const [description, setDescription] = useState(initial?.description ?? "");
  const { busy, error, run } = useAction();

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => onSubmit({ name, category, condition, description }));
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

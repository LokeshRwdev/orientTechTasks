"use client";

import React, { useState } from "react";
import { Layers } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Overlays";
import { STATUS_LABELS } from "@/lib/utils";
import type { TaskSummary } from "@/types/cadence";

export function TaskGroupModal({
  tasks,
  onClose,
  onSubmit,
}: {
  tasks: TaskSummary[];
  onClose: () => void;
  onSubmit: (title: string, description: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(() =>
    tasks.map((task) => task.title).join(" + ").slice(0, 180),
  );
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (tasks.length < 2 || title.trim().length < 2) return;
    setSaving(true);
    try {
      await onSubmit(title.trim(), description.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? () => undefined : onClose}
      title="Create supertask"
      titleId="create-task-group-title"
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <p className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            These tasks will stay intact and become members of this supertask.
          </p>
          <div className="mt-3 flex flex-col gap-2 max-h-44 overflow-y-auto">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="flex min-w-0 items-center gap-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2"
              >
                <Layers className="h-4 w-4 shrink-0 text-light-primary dark:text-dark-primary" aria-hidden="true" />
                <span className="font-mono text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  {task.task_key}
                </span>
                <span className="min-w-0 truncate text-body-sm">{task.title}</span>
                <span className="ml-auto shrink-0 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {STATUS_LABELS[task.status]}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-group-name" className="text-label-md font-medium">
            Supertask name
          </label>
          <input
            id="task-group-name"
            autoFocus
            required
            minLength={2}
            maxLength={180}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="task-group-description" className="text-label-md font-medium">
            Description <span className="font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">(optional)</span>
          </label>
          <textarea
            id="task-group-description"
            maxLength={4000}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What do these tasks accomplish together?"
            className="resize-y rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || title.trim().length < 2}>
            {saving ? "Creating…" : "Create supertask"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

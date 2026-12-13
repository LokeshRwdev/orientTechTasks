"use client";

import React, { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "@/components/ui/Overlays";
import { Button } from "@/components/ui/Button";
import { createMemberAction, updateMemberAction } from "@/actions/people";
import { useToast } from "@/components/providers/ToastProvider";
import { postgresUuidSchema } from "@/lib/validations/uuid";
import type { ProfileRecord, RoleRecord } from "@/types/cadence";

const memberFieldsSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid work email is required"),
  department: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  role_id: postgresUuidSchema,
  manager_id: z.string().optional(),
  status: z.enum(["active", "inactive"]),
  joined_on: z.string().optional(),
  capacity_limit: z.coerce.number().int().min(1).max(50),
  send_invite: z.boolean(),
  initial_password: z.string().optional(),
});

const createMemberFormSchema = memberFieldsSchema.superRefine((values, context) => {
  if (
    !values.send_invite &&
    (!values.initial_password || values.initial_password.length < 8)
  ) {
    context.addIssue({
      code: "custom",
      path: ["initial_password"],
      message: "Enter a temporary password with at least 8 characters.",
    });
  }
});

type MemberFormValues = z.infer<typeof memberFieldsSchema>;

interface MemberModalProps {
  open: boolean;
  onClose: () => void;
  editingMember: ProfileRecord | null;
  roles: RoleRecord[];
  managers: ProfileRecord[];
  defaultTodayStr: string;
  onSaved: () => void;
}

export function MemberModal({
  open,
  onClose,
  editingMember,
  roles,
  managers,
  defaultTodayStr,
  onSaved,
}: MemberModalProps) {
  const { showToast } = useToast();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const defaultRoleId =
    roles.find((r) => r.slug === "member")?.id ?? roles[0]?.id ?? "";
  const formSchema = editingMember ? memberFieldsSchema : createMemberFormSchema;

  const form = useForm<MemberFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      full_name: "",
      email: "",
      department: "",
      phone: "",
      role_id: defaultRoleId,
      manager_id: "",
      status: "active",
      joined_on: defaultTodayStr,
      capacity_limit: 5,
      send_invite: true,
      initial_password: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingMember) {
      form.reset({
        full_name: editingMember.full_name,
        email: editingMember.email,
        department: editingMember.department ?? "",
        phone: editingMember.phone ?? "",
        role_id: editingMember.role_id ?? defaultRoleId,
        manager_id: editingMember.manager_id ?? "",
        status: editingMember.status,
        joined_on: editingMember.joined_on,
        capacity_limit: editingMember.capacity_limit ?? 5,
        send_invite: false,
        initial_password: "",
      });
    } else {
      form.reset({
        full_name: "",
        email: "",
        department: "",
        phone: "",
        role_id: defaultRoleId,
        manager_id: "",
        status: "active",
        joined_on: defaultTodayStr,
        capacity_limit: 5,
        send_invite: true,
        initial_password: "",
      });
    }
  }, [open, editingMember, defaultRoleId, defaultTodayStr, form]);

  const sendInvite = useWatch({ control: form.control, name: "send_invite" });

  const onSubmit = async (values: MemberFormValues) => {
    setSubmitError(null);
    try {
      if (editingMember) {
        const res = await updateMemberAction({
          id: editingMember.id,
          full_name: values.full_name,
          department: values.department || null,
          phone: values.phone || null,
          role_id: values.role_id,
          manager_id: values.manager_id || null,
          status: values.status,
          joined_on: values.joined_on,
          capacity_limit: values.capacity_limit,
        });
        if (!res.ok) {
          setSubmitError(res.error);
          showToast(res.error, { variant: "error" });
          return;
        }
        showToast(`Updated ${values.full_name}`);
      } else {
        const res = await createMemberAction({
          full_name: values.full_name,
          email: values.email,
          department: values.department || null,
          phone: values.phone || null,
          role_id: values.role_id,
          manager_id: values.manager_id || null,
          status: values.status,
          joined_on: values.joined_on,
          capacity_limit: values.capacity_limit,
          send_invite: values.send_invite,
          initial_password:
            !values.send_invite && values.initial_password
              ? values.initial_password
              : undefined,
        });
        if (!res.ok) {
          setSubmitError(res.error);
          showToast(res.error, { variant: "error" });
          return;
        }
        showToast(
          values.send_invite
            ? `Invited ${values.full_name} via email`
            : `Created account for ${values.full_name}`,
        );
      }
      onSaved();
      handleClose();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not save this team member. Please try again.";
      setSubmitError(message);
      showToast(message, { variant: "error" });
    }
  };

  const handleClose = () => {
    setSubmitError(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editingMember ? "Edit team member" : "Add team member"}
      titleId="member-modal-title"
    >
      <form
        onSubmit={form.handleSubmit(onSubmit, (errors) => {
          const firstError = Object.values(errors).find(
            (error) => error?.message,
          );
          const message =
            firstError?.message?.toString() ??
            "Check the member details and try again.";
          setSubmitError(message);
          showToast(message, { variant: "error" });
        })}
        className="flex flex-col gap-4"
      >
        {submitError && (
          <div
            role="alert"
            className="rounded border border-danger/30 bg-danger-container px-3 py-2 text-body-sm text-on-danger-container"
          >
            {submitError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-name" className="font-body text-label-md">
              Full name
            </label>
            <input
              id="member-name"
              type="text"
              placeholder="e.g., Jordan Patel"
              {...form.register("full_name")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
            {form.formState.errors.full_name && (
              <p className="text-label-md text-danger">
                {form.formState.errors.full_name.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-email" className="font-body text-label-md">
              Email
            </label>
            <input
              id="member-email"
              type="email"
              disabled={Boolean(editingMember)}
              placeholder="jordan@example.com"
              {...form.register("email")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md disabled:opacity-60"
            />
            {form.formState.errors.email && (
              <p className="text-label-md text-danger">
                {form.formState.errors.email.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-dept" className="font-body text-label-md">
              Department
            </label>
            <input
              id="member-dept"
              type="text"
              placeholder="Engineering"
              {...form.register("department")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-phone" className="font-body text-label-md">
              Phone
            </label>
            <input
              id="member-phone"
              type="text"
              placeholder="+1 (415) 555-0192"
              {...form.register("phone")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-role" className="font-body text-label-md">
              Role
            </label>
            <select
              id="member-role"
              {...form.register("role_id")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-status" className="font-body text-label-md">
              Status
            </label>
            <select
              id="member-status"
              {...form.register("status")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="member-capacity"
              className="font-body text-label-md"
            >
              Task capacity
            </label>
            <input
              id="member-capacity"
              type="number"
              min={1}
              max={50}
              {...form.register("capacity_limit")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-manager" className="font-body text-label-md">
              Reports to (Manager)
            </label>
            <select
              id="member-manager"
              {...form.register("manager_id")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="">None</option>
              {managers
                .filter((m) => m.id !== editingMember?.id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-joined" className="font-body text-label-md">
              Joining date
            </label>
            <input
              id="member-joined"
              type="date"
              {...form.register("joined_on")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>
        </div>

        {!editingMember && (
          <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                {...form.register("send_invite")}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span className="font-body text-body-sm">
                Send Supabase email invitation link (recommended)
              </span>
            </label>

            {!sendInvite && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="member-password"
                  className="font-body text-label-md"
                >
                  Temporary password (min 8 chars)
                </label>
                <input
                  id="member-password"
                  type="password"
                  placeholder="OTgripTemp123!"
                  {...form.register("initial_password")}
                  className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
                />
                {form.formState.errors.initial_password && (
                  <p className="text-label-md text-danger">
                    {form.formState.errors.initial_password.message}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving..." : "Save member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

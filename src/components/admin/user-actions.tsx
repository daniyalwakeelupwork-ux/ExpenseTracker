"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, ShieldCheck, ShieldOff, UserCheck } from "lucide-react";
import { banUserAction, changeRoleAction, unbanUserAction } from "@/actions/admin";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { BAN_REASON_MAX } from "@/lib/admin";

type Target = { id: string; name: string; email: string; role: "CONSUMER" | "ADMIN"; status: "ACTIVE" | "BANNED" };
type Props = { user: Target; isSelf: boolean; isLastAdmin: boolean };
type Dialog = "ban" | "unban" | "role" | null;

/** Ban, unban and role controls. Every one asks for confirmation; the server re-checks everything. */
export function UserActions({ user, isSelf, isLastAdmin }: Props) {
  const [open, setOpen] = useState<Dialog>(null);
  const banned = user.status === "BANNED";
  const admin = user.role === "ADMIN";

  const lockedReason = isSelf
    ? "This is your own account. Another administrator has to make changes to it."
    : isLastAdmin
      ? "This is the only active administrator, so it can’t be banned or made a consumer. Make someone else an administrator first."
      : null;

  return (
    <div className="flex flex-col gap-4 px-5 pb-6 pt-5 sm:px-6">
      {lockedReason && <Alert tone="info">{lockedReason}</Alert>}

      <ActionRow
        title={banned ? "Account is banned" : "Account is active"}
        text={banned ? "This person can’t sign in. Their data is kept." : "This person can sign in and use EXPENSE TRACKER."}
      >
        {banned ? (
          <Button variant="secondary" disabled={isSelf} onClick={() => setOpen("unban")} leadingIcon={<UserCheck className="size-4" aria-hidden="true" />}>
            Unban account
          </Button>
        ) : (
          <Button variant="danger" disabled={Boolean(lockedReason)} onClick={() => setOpen("ban")} leadingIcon={<Ban className="size-4" aria-hidden="true" />}>
            Ban account
          </Button>
        )}
      </ActionRow>

      <ActionRow
        title={admin ? "Administrator" : "Consumer"}
        text={admin ? "Can open the admin area and manage users and shared categories." : "Can use their own ledger only."}
      >
        <Button
          variant="secondary"
          disabled={isSelf || (admin && isLastAdmin)}
          onClick={() => setOpen("role")}
          leadingIcon={admin ? <ShieldOff className="size-4" aria-hidden="true" /> : <ShieldCheck className="size-4" aria-hidden="true" />}
        >
          {admin ? "Make consumer" : "Make administrator"}
        </Button>
      </ActionRow>

      {open === "ban" && <BanDialog user={user} onClose={() => setOpen(null)} />}
      {open === "unban" && (
        <RunDialog
          title={`Unban ${user.name}?`}
          confirmLabel="Unban account"
          tone="primary"
          run={() => unbanUserAction(user.id)}
          successTitle="Account unbanned"
          onClose={() => setOpen(null)}
        >
          <p>{user.email} will be able to sign in again straight away. The unban is recorded in the audit log.</p>
        </RunDialog>
      )}
      {open === "role" && (
        <RunDialog
          title={admin ? `Make ${user.name} a consumer?` : `Make ${user.name} an administrator?`}
          confirmLabel={admin ? "Make consumer" : "Make administrator"}
          tone={admin ? "danger" : "primary"}
          run={() => changeRoleAction(user.id, { role: admin ? "CONSUMER" : "ADMIN" })}
          successTitle="Role changed"
          onClose={() => setOpen(null)}
        >
          <p>
            {admin
              ? `${user.email} will lose access to the admin area on their next page load. Their own ledger is unchanged.`
              : `${user.email} will be able to ban and unban accounts, change roles and manage shared categories. They still can’t see anyone else’s expenses.`}
          </p>
          <p className="text-muted">They’ll get a notice in EXPENSE TRACKER, and the change is recorded in the audit log.</p>
        </RunDialog>
      )}
    </div>
  );
}

function ActionRow({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted">{text}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

type Result = { ok: true; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function useRun(onClose: () => void, successTitle: string) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const run = async (fn: () => Promise<Result>) => {
    setPending(true);
    setError(null);
    try {
      const result = await fn();
      if (result.ok) {
        toast({ tone: "success", title: successTitle, description: result.message });
        onClose();
        router.refresh();
        return;
      }
      setError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
    } catch {
      setError("That didn’t work. Check your connection and try again.");
    }
    setPending(false);
  };
  return { pending, error, fieldErrors, run };
}

function RunDialog({
  title,
  confirmLabel,
  tone,
  run: action,
  successTitle,
  onClose,
  children,
}: {
  title: string;
  confirmLabel: string;
  tone: "danger" | "primary";
  run: () => Promise<Result>;
  successTitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { pending, error, run } = useRun(onClose, successTitle);
  return (
    <ConfirmDialog title={title} confirmLabel={confirmLabel} tone={tone} pending={pending} error={error} onConfirm={() => run(action)} onClose={onClose}>
      {children}
    </ConfirmDialog>
  );
}

function BanDialog({ user, onClose }: { user: Target; onClose: () => void }) {
  const formId = useId();
  const [reason, setReason] = useState("");
  const { pending, error, fieldErrors, run } = useRun(onClose, "Account banned");
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      dismissible={!pending}
      title={`Ban ${user.name}?`}
      description={`${user.email} will be signed out everywhere and won’t be able to sign in until an administrator unbans the account. Their data is kept.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="danger" loading={pending}>
            Ban account
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => banUserAction(user.id, { reason }));
        }}
      >
        {error && <Alert tone="error">{error}</Alert>}
        <Field
          label="Reason"
          optional
          error={fieldErrors.reason}
          hint={`Recorded in the audit log, not shown to the person. ${reason.length}/${BAN_REASON_MAX}`}
        >
          <Textarea rows={3} maxLength={BAN_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Repeated spam registrations" />
        </Field>
      </form>
    </Modal>
  );
}

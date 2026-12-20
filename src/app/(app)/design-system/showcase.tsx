"use client";

import { useState, type ReactNode } from "react";
import { Ellipsis, Inbox, Mail, Pencil, Plus, Search, Trash } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Dropdown,
  DropdownItem,
  DropdownSeparator,
  EmptyState,
  Field,
  Input,
  Modal,
  PasswordInput,
  Select,
  Skeleton,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Textarea,
  useToast,
} from "@/components/ui";
import { Checkbox } from "@/components/ui/input";

const swatches = [
  { name: "Paper", className: "bg-paper" },
  { name: "Surface", className: "bg-surface" },
  { name: "Line", className: "bg-line" },
  { name: "Ink", className: "bg-ink" },
  { name: "Pine 800", className: "bg-pine-800" },
  { name: "Pine 500", className: "bg-pine-500" },
  { name: "Accent", className: "bg-accent" },
  { name: "Positive", className: "bg-positive" },
  { name: "Warning", className: "bg-warning" },
  { name: "Danger", className: "bg-danger" },
];

const components = [
  { name: "Button", variants: "primary · secondary · subtle · ghost · danger", status: "Ready" },
  { name: "Field / Input", variants: "text · password · textarea · checkbox", status: "Ready" },
  { name: "Select", variants: "native, styled", status: "Ready" },
  { name: "Modal", variants: "dialog · bottom sheet on phones", status: "Ready" },
  { name: "Charts", variants: "trend · category · budget", status: "Planned" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

export function Showcase() {
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Section title="Colour">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {swatches.map((s) => (
            <div key={s.name} className="flex flex-col gap-1.5">
              <span className={`h-12 rounded-lg ring-1 ring-line ${s.className}`} />
              <span className="text-xs text-muted">{s.name}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <p className="font-display text-3xl tracking-[-0.02em]">Fraunces for headings</p>
          <p className="mt-1 text-sm text-muted">Hanken Grotesk for interface text, with tabular figures: 1,234.50</p>
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button leadingIcon={<Plus className="size-4" aria-hidden="true" />}>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="subtle">Subtle</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Delete</Button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Button loading>Saving</Button>
          <Button disabled variant="secondary">
            Disabled
          </Button>
          <Button size="icon" variant="secondary" aria-label="Edit">
            <Pencil className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </Section>

      <Section title="Form controls">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Email address" hint="We never share your email.">
            <Input type="email" placeholder="you@example.com" leadingIcon={<Mail />} />
          </Field>
          <Field label="Password" error="Use at least 8 characters">
            <PasswordInput defaultValue="short" />
          </Field>
          <Field label="Payment method">
            <Select
              defaultValue=""
              placeholder="Choose a method"
              options={[
                { value: "CASH", label: "Cash" },
                { value: "CREDIT_CARD", label: "Credit card" },
                { value: "DEBIT_CARD", label: "Debit card" },
              ]}
            />
          </Field>
          <Field label="Search">
            <Input placeholder="Search…" leadingIcon={<Search />} />
          </Field>
          <Field label="Notes" optional className="sm:col-span-2">
            <Textarea placeholder="Anything worth remembering" />
          </Field>
          <Checkbox label="Remember this choice" />
        </div>
      </Section>

      <Section title="Badges and feedback">
        <div className="flex flex-wrap gap-2">
          <Badge>Neutral</Badge>
          <Badge tone="positive" dot>
            On track
          </Badge>
          <Badge tone="warning" dot>
            Warning
          </Badge>
          <Badge tone="danger" dot>
            Exceeded
          </Badge>
          <Badge tone="info">Info</Badge>
          <Badge tone="accent">Shared</Badge>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => toast({ tone: "success", title: "Changes saved" })}>
            Success toast
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => toast({ tone: "warning", title: "Approaching limit", description: "An example warning message." })}
          >
            Warning toast
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => toast({ tone: "error", title: "Something went wrong", description: "Please try again." })}
          >
            Error toast
          </Button>
        </div>
        <div className="mt-6 flex items-center gap-5 border-t border-line pt-5 text-pine-600">
          <Spinner size="sm" />
          <Spinner />
          <Spinner size="lg" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      </Section>

      <Card className="xl:col-span-2">
        <CardHeader
          title="Table"
          description="Component inventory"
          action={
            <Dropdown
              label="Table actions"
              trigger={(props) => (
                <Button {...props} size="icon-sm" variant="ghost" aria-label="Table actions">
                  <Ellipsis className="size-4" aria-hidden="true" />
                </Button>
              )}
            >
              <DropdownItem icon={<Pencil aria-hidden="true" />} onSelect={() => setModalOpen(true)}>
                Open modal
              </DropdownItem>
              <DropdownItem icon={<Inbox aria-hidden="true" />} onSelect={() => toast({ title: "Menu item selected" })}>
                Show toast
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem tone="danger" icon={<Trash aria-hidden="true" />} onSelect={() => setConfirmOpen(true)}>
                Confirm a destructive action
              </DropdownItem>
            </Dropdown>
          }
        />
        <div className="mt-4 border-t border-line">
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>Component</TableHeaderCell>
                <TableHeaderCell className="hidden sm:table-cell">Variants</TableHeaderCell>
                <TableHeaderCell align="right">Status</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {components.map((c) => (
                <TableRow key={c.name}>
                  <TableCell className="font-medium text-ink">{c.name}</TableCell>
                  <TableCell className="hidden text-muted sm:table-cell">{c.variants}</TableCell>
                  <TableCell align="right">
                    <Badge tone={c.status === "Ready" ? "positive" : "neutral"} dot>
                      {c.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <CardFooter>
          <Button variant="secondary" size="sm" onClick={() => setModalOpen(true)}>
            Open modal
          </Button>
        </CardFooter>
      </Card>

      <Card className="xl:col-span-2">
        <EmptyState
          icon={<Inbox />}
          title="Empty state"
          description="Explains why a region is empty and what to do next."
          action={<Button size="sm">Primary action</Button>}
        />
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Example dialog"
        description="Dialogs keep focus inside until they are closed."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setModalOpen(false)}>Save</Button>
          </>
        }
      >
        <Field label="Name">
          <Input placeholder="Type something" />
        </Field>
      </Modal>

      <Modal
        size="sm"
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete this item?"
        description="This is how sensitive actions will be confirmed. Nothing is deleted here."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={() => setConfirmOpen(false)}>
              Delete
            </Button>
          </>
        }
      />
    </div>
  );
}

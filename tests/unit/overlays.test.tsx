import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { Modal } from "@/components/ui/modal";
import { ToastProvider, useToast } from "@/components/ui/toast";

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Delete expense?">
        Body text
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("opens and closes via the close button", async () => {
    render(<ModalHarness />);
    const dialog = document.querySelector("dialog")!;
    expect(dialog.open).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(dialog.open).toBe(true);
    expect(dialog).toHaveAccessibleName("Delete expense?");
    await userEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(dialog.open).toBe(false);
  });
});

describe("Dropdown", () => {
  function Menu({ onEdit }: { onEdit: () => void }) {
    return (
      <Dropdown
        label="Row actions"
        trigger={(props) => (
          <button type="button" {...props}>
            Actions
          </button>
        )}
      >
        <DropdownItem onSelect={onEdit}>Edit</DropdownItem>
        <DropdownItem onSelect={() => {}}>Duplicate</DropdownItem>
      </Dropdown>
    );
  }

  it("opens, focuses the first item and supports arrow keys", async () => {
    render(<Menu onEdit={() => {}} />);
    const trigger = screen.getByRole("button", { name: "Actions" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitem", { name: "Edit" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Duplicate" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("runs the selected action and closes", async () => {
    const onEdit = vi.fn();
    render(<Menu onEdit={onEdit} />);
    await userEvent.click(screen.getByRole("button", { name: "Actions" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("Toast", () => {
  function Trigger() {
    const { toast } = useToast();
    return <Button onClick={() => toast({ tone: "success", title: "Expense saved" })}>Notify</Button>;
  }

  it("announces and dismisses toasts", async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Notify" }));
    expect(screen.getByText("Expense saved")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByText("Expense saved")).not.toBeInTheDocument();
  });
});

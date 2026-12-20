import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Field } from "@/components/ui/field";
import { Input, PasswordInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

describe("Field", () => {
  it("associates the label with the control", () => {
    render(
      <Field label="Email address">
        <Input />
      </Field>,
    );
    expect(screen.getByLabelText("Email address")).toBeInTheDocument();
  });

  it("marks the control invalid and links the error message", () => {
    render(
      <Field label="Email address" error="Enter a valid email address">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Email address");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a valid email address");
  });

  it("links hints when there is no error", () => {
    render(
      <Field label="Category" hint="Pick the closest match">
        <Select options={[{ value: "a", label: "Food" }]} />
      </Field>,
    );
    expect(screen.getByLabelText("Category")).toHaveAccessibleDescription("Pick the closest match");
  });
});

describe("PasswordInput", () => {
  it("toggles visibility", async () => {
    render(
      <Field label="Password">
        <PasswordInput />
      </Field>,
    );
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    await userEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
  });
});

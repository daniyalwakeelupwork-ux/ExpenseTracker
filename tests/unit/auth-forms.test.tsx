import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginForm } from "@/components/auth/login-form";

const loginAction = vi.fn();
const registerAction = vi.fn();
vi.mock("@/actions/auth", () => ({
  loginAction: (...args: unknown[]) => loginAction(...args),
  registerAction: (...args: unknown[]) => registerAction(...args),
}));
import { RegisterForm } from "@/components/auth/register-form";
import { ToastProvider } from "@/components/ui/toast";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

describe("auth validation schemas", () => {
  it("rejects malformed email addresses", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });

  it("enforces password strength and confirmation", () => {
    const base = { name: "Ayesha Khan", email: "ayesha@example.com" };
    expect(registerSchema.safeParse({ ...base, password: "weak", confirmPassword: "weak" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "Strong123", confirmPassword: "Strong124" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "Strong123", confirmPassword: "Strong123" }).success).toBe(true);
  });

  it("rejects passwords longer than bcrypt can hash", () => {
    const long = "Aa1" + "x".repeat(70);
    const base = { name: "Ayesha Khan", email: "ayesha@example.com" };
    expect(registerSchema.safeParse({ ...base, password: long, confirmPassword: long }).success).toBe(false);
  });
});

describe("LoginForm", () => {
  it("shows field errors when submitted empty", async () => {
    render(
      <ToastProvider>
        <LoginForm />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter your email address")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
  });

  it("sends credentials to the server and shows its error", async () => {
    loginAction.mockResolvedValueOnce({ error: "Incorrect email or password." });
    render(
      <ToastProvider>
        <LoginForm callbackUrl="/budgets" />
      </ToastProvider>,
    );
    await userEvent.type(screen.getByLabelText("Email address"), "user@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "anything");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(loginAction).toHaveBeenCalledWith({ email: "user@example.com", password: "anything", callbackUrl: "/budgets" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
  });
});

describe("RegisterForm", () => {
  it("updates the password checklist live and reports mismatches", async () => {
    render(
      <ToastProvider>
        <RegisterForm />
      </ToastProvider>,
    );
    await userEvent.type(screen.getByLabelText("Full name"), "Ayesha Khan");
    await userEvent.type(screen.getByLabelText("Email address"), "ayesha@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "Strong123");
    expect(screen.getByText("A number")).toHaveTextContent("(met)");
    await userEvent.type(screen.getByLabelText("Confirm password"), "Different1");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(registerAction).not.toHaveBeenCalled();
  });

  it("shows a duplicate-email error returned by the server on the email field", async () => {
    registerAction.mockResolvedValueOnce({ fieldErrors: { email: "An account with this email already exists." } });
    render(
      <ToastProvider>
        <RegisterForm />
      </ToastProvider>,
    );
    await userEvent.type(screen.getByLabelText("Full name"), "Ayesha Khan");
    await userEvent.type(screen.getByLabelText("Email address"), "ayesha@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "Strong123");
    await userEvent.type(screen.getByLabelText("Confirm password"), "Strong123");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("An account with this email already exists.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveAttribute("aria-invalid", "true");
  });
});

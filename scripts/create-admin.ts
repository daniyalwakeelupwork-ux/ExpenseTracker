/**
 * Create the first administrator (or promote an existing account).
 *
 *   npm run admin:create                                   (asks for everything)
 *   npm run admin:create admin@example.com "Site Admin"
 *   npm run admin:create someone@example.com promote       (promote an existing account)
 *   npm run admin:create -- --email admin@example.com --name "Site Admin"   (bash/cmd)
 *
 * Positional arguments are accepted because PowerShell strips the `--`
 * separator, which makes npm swallow `--email`/`--name` as its own options.
 *
 * The password is typed at a hidden prompt (or piped on stdin) and is never
 * accepted as a command-line argument, so it doesn't end up in shell history.
 */
import { parseArgs } from "node:util";
import readline from "node:readline";
import { PrismaClient } from "@prisma/client";
import { passwordRules } from "@/lib/validation/auth";
import { bootstrapAdmin } from "@/server/admin/bootstrap";

function promptVisible(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const rlAny = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let muted = false;
    rlAny._writeToOutput = (s: string) => {
      if (!muted) rlAny.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

async function readPipedPassword(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8").split(/\r?\n/)[0] ?? "";
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      email: { type: "string" },
      name: { type: "string" },
      promote: { type: "boolean", default: false },
    },
  });

  const promote = values.promote || positionals.some((p) => p.toLowerCase() === "promote");
  let email = values.email ?? positionals.find((p) => p.includes("@"));
  let name =
    values.name ?? (positionals.filter((p) => p !== email && p.toLowerCase() !== "promote").join(" ").trim() || undefined);

  if (!email && process.stdin.isTTY) email = await promptVisible("Email address: ");
  if (!email) {
    console.error('Usage: npm run admin:create <email> "<full name>"   or   npm run admin:create <email> promote');
    process.exit(1);
  }
  const db = new PrismaClient();
  try {
    const existing = await db.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true } });
    let password: string | undefined;

    if (!existing) {
      if (!name && process.stdin.isTTY) name = await promptVisible("Full name: ");
      if (!name) {
        console.error("A full name is required when creating a new administrator.");
        process.exit(1);
      }
      if (process.stdin.isTTY) {
        console.log(`Password requirements: ${passwordRules.map((r) => r.label.toLowerCase()).join(", ")}.`);
        password = await promptHidden("Password: ");
        const confirm = await promptHidden("Confirm password: ");
        if (password !== confirm) {
          console.error("Passwords do not match.");
          process.exit(1);
        }
      } else {
        password = await readPipedPassword();
      }
    }

    const result = await bootstrapAdmin(
      db,
      { name: name ?? "", email, password },
      { promoteExisting: promote },
    );

    if (!result.ok) {
      console.error(`Could not create administrator: ${result.error}`);
      process.exit(1);
    }
    const messages = {
      created: "Administrator account created.",
      promoted: "Existing account promoted to administrator.",
      already_admin: "That account is already an administrator. Nothing changed.",
    };
    console.log(messages[result.action]);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

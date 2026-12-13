import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import type { Role } from "@prisma/client";
import authConfig from "@/lib/auth.config";
import { isAccountSessionValid } from "@/lib/auth-session";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const ROLES = [
  "ADMIN",
  "DOCTOR",
  "FRONTDESK",
  "LAB_TECH",
  "PHARMACIST",
  "NURSE",
] as const satisfies readonly Role[];

function isRole(value: unknown): value is Role {
  return ROLES.some((role) => role === value);
}

declare module "next-auth" {
  interface User {
    role: Role;
    specialty?: string | null;
    firstName: string;
    lastName: string;
    accountUpdatedAt: string;
  }
  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
      specialty?: string | null;
      firstName: string;
      lastName: string;
      accountUpdatedAt: string;
    };
  }
}

const {
  handlers,
  auth: nextAuth,
  signIn,
  signOut,
} = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
        });
        if (!user || !user.isActive) return null;

        const ok = await compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          role: user.role,
          specialty: user.specialty,
          firstName: user.firstName,
          lastName: user.lastName,
          accountUpdatedAt: user.updatedAt.toISOString(),
        };
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.specialty = user.specialty;
        token.firstName = user.firstName;
        token.lastName = user.lastName;
        token.accountUpdatedAt = user.accountUpdatedAt;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        if (
          typeof token.id !== "string" ||
          !isRole(token.role) ||
          (token.specialty !== null && typeof token.specialty !== "string") ||
          typeof token.firstName !== "string" ||
          typeof token.lastName !== "string"
        ) {
          throw new Error("Invalid authentication token");
        }

        session.user.id = token.id;
        session.user.role = token.role;
        session.user.specialty = token.specialty;
        session.user.firstName = token.firstName;
        session.user.lastName = token.lastName;
        session.user.accountUpdatedAt =
          typeof token.accountUpdatedAt === "string"
            ? token.accountUpdatedAt
            : "";
        session.user.name = `${token.firstName} ${token.lastName}`;
      }
      return session;
    },
  },
});

export { handlers, signIn, signOut };

export async function auth() {
  const session = await nextAuth();
  if (!session?.user) return null;
  if (typeof session.user.accountUpdatedAt !== "string") return null;

  const account = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isActive: true, updatedAt: true },
  });
  if (!isAccountSessionValid(account, session.user.accountUpdatedAt)) {
    return null;
  }

  return session;
}

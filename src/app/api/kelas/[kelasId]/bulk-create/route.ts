import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";
import { bulkCreateSchema } from "@/lib/validators";
import bcrypt from "bcryptjs";
import crypto from "crypto";

export const maxDuration = 30;

const SAFE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

function generatePassword(length = 6): string {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => SAFE_CHARS[b % SAFE_CHARS.length]).join("");
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

async function ensureSlug(kelasId: string, kelasName: string): Promise<string> {
  const kelas = await prisma.kelas.findUnique({
    where: { id: kelasId },
    select: { slug: true },
  });
  if (kelas?.slug) return kelas.slug;

  const base = slugify(kelasName);
  let candidate = base;
  let suffix = 2;
  while (await prisma.kelas.findFirst({ where: { slug: candidate, NOT: { id: kelasId } } })) {
    candidate = `${base}${suffix}`;
    suffix++;
  }

  await prisma.kelas.update({ where: { id: kelasId }, data: { slug: candidate } });
  return candidate;
}

function cleanNis(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ kelasId: string }> }
) {
  try {
    const t0 = Date.now();
    const session = await requireGuru();
    const { kelasId } = await params;

    const kelas = await prisma.kelas.findFirst({
      where: { id: kelasId, guruId: session.user.id },
    });
    if (!kelas) {
      return NextResponse.json({ error: "Kelas tidak ditemukan" }, { status: 404 });
    }

    const body = await req.json();
    const data = bulkCreateSchema.parse(body);

    const entries = data.entries.map((e) => ({
      name: e.name,
      nis: cleanNis(e.nis),
    }));

    // Check duplicate NIS within input
    const nisValues = entries.map((e, i) => ({ nis: e.nis, line: i + 1 })).filter((e) => e.nis);
    const nisSeen = new Map<string, number>();
    const duplicates: { nis: string; lines: number[] }[] = [];
    for (const { nis, line } of nisValues) {
      const prev = nisSeen.get(nis!);
      if (prev !== undefined) {
        const existing = duplicates.find((d) => d.nis === nis);
        if (existing) {
          existing.lines.push(line);
        } else {
          duplicates.push({ nis: nis!, lines: [prev, line] });
        }
      } else {
        nisSeen.set(nis!, line);
      }
    }
    if (duplicates.length > 0) {
      const detail = duplicates.map((d) => `NIS "${d.nis}" di baris ${d.lines.join(", ")}`).join("; ");
      return NextResponse.json(
        { error: `NIS duplikat dalam input: ${detail}` },
        { status: 400 }
      );
    }

    const slug = await ensureSlug(kelasId, kelas.name);
    const tSlug = Date.now();

    const passwords: string[] = [];
    const hashes: string[] = [];
    for (let i = 0; i < entries.length; i++) {
      const pw = generatePassword();
      passwords.push(pw);
      hashes.push(await bcrypt.hash(pw, 10));
    }
    const tHash = Date.now();

    const userIds = entries.map(() => crypto.randomUUID());

    const result = await prisma.$transaction(async (tx) => {
      // NIS uniqueness check INSIDE the transaction
      const inputNisList = entries.map((e) => e.nis).filter((n): n is string => n !== null);
      if (inputNisList.length > 0) {
        const memberUserIds = await tx.kelasMember.findMany({
          where: { kelasId },
          select: { userId: true },
        });
        const existingUserIds = memberUserIds.map((m) => m.userId);
        if (existingUserIds.length > 0) {
          const existing = await tx.user.findMany({
            where: { id: { in: existingUserIds }, nis: { in: inputNisList } },
            select: { nis: true },
          });
          if (existing.length > 0) {
            const taken = existing.map((u) => u.nis).join(", ");
            throw new Error(`NIS_CONFLICT:NIS sudah dipakai di kelas ini: ${taken}`);
          }
        }
      }
      const tNisCheck = Date.now();

      const current = await tx.kelas.findUnique({
        where: { id: kelasId },
        select: { lastStudentNum: true },
      });
      let num = current?.lastStudentNum ?? 0;

      const userData = entries.map((e, i) => {
        num++;
        const username = `${slug}-${num.toString().padStart(2, "0")}`;
        const email = `${username}@siswa.bengkelkode.id`;
        return {
          id: userIds[i],
          name: e.name,
          email,
          username,
          nis: e.nis,
          passwordHash: hashes[i],
          role: "SISWA" as const,
        };
      });

      await tx.user.createMany({ data: userData });
      const tUsers = Date.now();

      await tx.kelasMember.createMany({
        data: userIds.map((uid) => ({ kelasId, userId: uid })),
      });
      const tMembers = Date.now();

      await tx.kelas.update({
        where: { id: kelasId },
        data: { lastStudentNum: num },
      });
      const tUpdate = Date.now();

      const created = userData.map((u, i) => ({
        name: u.name,
        nis: u.nis,
        username: u.username,
        password: passwords[i],
      }));

      console.log(
        `[bulk-create] n=${entries.length} ` +
        `slug=${tSlug - t0}ms hash=${tHash - tSlug}ms ` +
        `nisCheck=${tNisCheck - tHash}ms users=${tUsers - tNisCheck}ms ` +
        `members=${tMembers - tUsers}ms update=${tUpdate - tMembers}ms ` +
        `total=${tUpdate - t0}ms`
      );

      return created;
    }, { maxWait: 10000, timeout: 30000 });

    return NextResponse.json({ students: result }, { status: 201 });
  } catch (error) {
    console.error("Bulk create error:", error);
    if (error instanceof Error && error.message.startsWith("NIS_CONFLICT:")) {
      return NextResponse.json(
        { error: error.message.replace("NIS_CONFLICT:", "") },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof Error && error.name === "ZodError") {
      return NextResponse.json({ error: "Data tidak valid" }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes("Unique constraint")) {
      return NextResponse.json(
        { error: "Username sudah terpakai. Coba lagi." },
        { status: 409 }
      );
    }
    const message = error instanceof Error ? error.message : "Terjadi kesalahan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";
import { bulkCreateSchema } from "@/lib/validators";
import bcrypt from "bcryptjs";
import crypto from "crypto";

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

export async function POST(
  req: Request,
  { params }: { params: Promise<{ kelasId: string }> }
) {
  try {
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

    const slug = await ensureSlug(kelasId, kelas.name);

    const credentials: { name: string; username: string; password: string }[] = [];
    const hashes: string[] = [];
    for (const name of data.names) {
      const pw = generatePassword();
      credentials.push({ name, username: "", password: pw });
      hashes.push(await bcrypt.hash(pw, 12));
    }

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.kelas.findUnique({
        where: { id: kelasId },
        select: { lastStudentNum: true },
      });
      let num = current?.lastStudentNum ?? 0;

      const created: { name: string; username: string; password: string }[] = [];

      for (let i = 0; i < data.names.length; i++) {
        num++;
        const username = `${slug}-${num.toString().padStart(2, "0")}`;
        const email = `${username}@siswa.bengkelkode.id`;

        const user = await tx.user.create({
          data: {
            name: data.names[i],
            email,
            username,
            passwordHash: hashes[i],
            role: "SISWA",
          },
        });

        await tx.kelasMember.create({
          data: { kelasId, userId: user.id },
        });

        created.push({
          name: data.names[i],
          username,
          password: credentials[i].password,
        });
      }

      await tx.kelas.update({
        where: { id: kelasId },
        data: { lastStudentNum: num },
      });

      return created;
    });

    return NextResponse.json({ students: result }, { status: 201 });
  } catch (error) {
    console.error("Bulk create error:", error);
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

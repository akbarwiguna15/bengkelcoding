import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const SAFE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

function generatePassword(length = 6): string {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => SAFE_CHARS[b % SAFE_CHARS.length]).join("");
}

export async function POST(
  _req: Request,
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

    const members = await prisma.kelasMember.findMany({
      where: { kelasId },
      include: { user: { select: { id: true, name: true, username: true, nis: true, role: true } } },
      orderBy: { joinedAt: "asc" },
    });

    const students = members.filter((m) => m.user.role === "SISWA");
    if (students.length === 0) {
      return NextResponse.json({ error: "Tidak ada siswa di kelas ini" }, { status: 404 });
    }

    const passwords: string[] = students.map(() => generatePassword());
    const hashes: string[] = [];
    for (const pw of passwords) {
      hashes.push(await bcrypt.hash(pw, 12));
    }

    await prisma.$transaction(
      students.map((m, i) =>
        prisma.user.update({
          where: { id: m.user.id },
          data: { passwordHash: hashes[i] },
        })
      )
    );

    const result = students.map((m, i) => ({
      name: m.user.name,
      nis: m.user.nis,
      username: m.user.username,
      password: passwords[i],
    }));

    return NextResponse.json({ students: result });
  } catch (error) {
    console.error("Bulk reset password error:", error);
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Terjadi kesalahan" }, { status: 500 });
  }
}

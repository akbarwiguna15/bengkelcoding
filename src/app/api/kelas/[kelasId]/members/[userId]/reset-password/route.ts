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
  { params }: { params: Promise<{ kelasId: string; userId: string }> }
) {
  try {
    const session = await requireGuru();
    const { kelasId, userId } = await params;

    const kelas = await prisma.kelas.findFirst({
      where: { id: kelasId, guruId: session.user.id },
    });
    if (!kelas) {
      return NextResponse.json({ error: "Kelas tidak ditemukan" }, { status: 404 });
    }

    const member = await prisma.kelasMember.findUnique({
      where: { kelasId_userId: { kelasId, userId } },
      include: { user: { select: { id: true, name: true, username: true, nis: true } } },
    });
    if (!member) {
      return NextResponse.json({ error: "Siswa tidak ditemukan di kelas ini" }, { status: 404 });
    }

    const password = generatePassword();
    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return NextResponse.json({
      name: member.user.name,
      nis: member.user.nis,
      username: member.user.username,
      password,
    });
  } catch (error) {
    console.error("Reset password error:", error);
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Terjadi kesalahan" }, { status: 500 });
  }
}

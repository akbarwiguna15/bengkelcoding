import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";

function cleanNis(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function PATCH(
  req: Request,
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
    });
    if (!member) {
      return NextResponse.json({ error: "Siswa tidak ditemukan di kelas ini" }, { status: 404 });
    }

    const body = await req.json();
    const nis = cleanNis(body.nis);

    if (nis !== null) {
      const existing = await prisma.$transaction(async (tx) => {
        const memberUserIds = await tx.kelasMember.findMany({
          where: { kelasId },
          select: { userId: true },
        });
        const otherUserIds = memberUserIds
          .map((m) => m.userId)
          .filter((id) => id !== userId);

        if (otherUserIds.length === 0) return null;

        return tx.user.findFirst({
          where: { id: { in: otherUserIds }, nis },
          select: { name: true },
        });
      });

      if (existing) {
        return NextResponse.json(
          { error: `NIS "${nis}" sudah dipakai oleh ${existing.name} di kelas ini` },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { nis },
      select: { id: true, nis: true },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Update member error:", error);
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Terjadi kesalahan" }, { status: 500 });
  }
}

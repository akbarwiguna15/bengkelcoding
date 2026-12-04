import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";

export async function GET(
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
      include: { user: { select: { name: true, username: true, nis: true } } },
    });
    if (!member) {
      return NextResponse.json({ error: "Siswa tidak ditemukan di kelas ini" }, { status: 404 });
    }

    const otherMembershipCount = await prisma.kelasMember.count({
      where: { userId, NOT: { kelasId } },
    });

    const submissionCount = await prisma.submission.count({
      where: { studentId: userId },
    });

    const eventCount = await prisma.studentEvent.count({
      where: { studentId: userId, classId: kelasId },
    });

    return NextResponse.json({
      studentName: member.user.name,
      studentNis: member.user.nis,
      studentUsername: member.user.username,
      submissionCount,
      eventCount,
      isOrphan: otherMembershipCount === 0,
      otherClassCount: otherMembershipCount,
    });
  } catch (error) {
    console.error("Member delete summary error:", error);
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Terjadi kesalahan" }, { status: 500 });
  }
}

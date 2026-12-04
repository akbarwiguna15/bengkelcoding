import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ kelasId: string }> }
) {
  try {
    const session = await requireGuru();
    const { kelasId } = await params;

    const kelas = await prisma.kelas.findFirst({
      where: { id: kelasId, guruId: session.user.id },
      select: { id: true, name: true },
    });
    if (!kelas) {
      return NextResponse.json({ error: "Kelas tidak ditemukan" }, { status: 404 });
    }

    const memberRows = await prisma.kelasMember.findMany({
      where: { kelasId },
      select: { userId: true },
    });
    const memberUserIds = memberRows.map((m) => m.userId);

    const assignmentCount = await prisma.soalAssignment.count({
      where: { kelasId },
    });

    const eventCount = await prisma.studentEvent.count({
      where: { classId: kelasId },
    });

    let submissionCount = 0;
    if (memberUserIds.length > 0) {
      const assignedSoalIds = (
        await prisma.soalAssignment.findMany({
          where: { kelasId },
          select: { soalId: true },
        })
      ).map((a) => a.soalId);

      if (assignedSoalIds.length > 0) {
        submissionCount = await prisma.submission.count({
          where: {
            studentId: { in: memberUserIds },
            soalId: { in: assignedSoalIds },
          },
        });
      }
    }

    let orphanCount = 0;
    for (const uid of memberUserIds) {
      const otherCount = await prisma.kelasMember.count({
        where: { userId: uid, NOT: { kelasId } },
      });
      if (otherCount === 0) orphanCount++;
    }

    return NextResponse.json({
      kelasName: kelas.name,
      memberCount: memberUserIds.length,
      assignmentCount,
      submissionCount,
      eventCount,
      orphanCount,
    });
  } catch (error) {
    console.error("Delete summary error:", error);
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Terjadi kesalahan" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ kelasId: string }> }
) {
  try {
    const t0 = Date.now();
    const session = await requireGuru();
    const { kelasId } = await params;

    const kelas = await prisma.kelas.findFirst({
      where: { id: kelasId, guruId: session.user.id },
      select: { id: true, name: true },
    });
    if (!kelas) {
      return NextResponse.json({ error: "Kelas tidak ditemukan" }, { status: 404 });
    }

    // Phase 1: three independent queries in parallel
    const [memberRows, assignmentRows, eventCount] = await Promise.all([
      prisma.kelasMember.findMany({
        where: { kelasId },
        select: { userId: true },
      }),
      prisma.soalAssignment.findMany({
        where: { kelasId },
        select: { soalId: true },
      }),
      prisma.studentEvent.count({ where: { classId: kelasId } }),
    ]);

    const memberUserIds = memberRows.map((m) => m.userId);
    const assignedSoalIds = assignmentRows.map((a) => a.soalId);

    // Phase 2: orphan check (single groupBy) + submission count in parallel
    const [membershipCounts, submissionCount] = await Promise.all([
      memberUserIds.length > 0
        ? prisma.kelasMember.groupBy({
            by: ["userId"],
            where: { userId: { in: memberUserIds } },
            _count: { userId: true },
          })
        : Promise.resolve([]),
      memberUserIds.length > 0 && assignedSoalIds.length > 0
        ? prisma.submission.count({
            where: {
              studentId: { in: memberUserIds },
              soalId: { in: assignedSoalIds },
            },
          })
        : Promise.resolve(0),
    ]);

    const orphanCount = membershipCounts.filter(
      (m) => m._count.userId === 1
    ).length;

    const elapsed = Date.now() - t0;
    console.log(
      `[delete-summary] "${kelas.name}" members=${memberUserIds.length} ` +
      `assignments=${assignmentRows.length} submissions=${submissionCount} ` +
      `events=${eventCount} orphans=${orphanCount} ${elapsed}ms`
    );

    return NextResponse.json({
      kelasName: kelas.name,
      memberCount: memberUserIds.length,
      assignmentCount: assignmentRows.length,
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

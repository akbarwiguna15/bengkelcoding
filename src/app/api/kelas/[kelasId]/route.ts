import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";

export const maxDuration = 60;

export async function DELETE(
  req: Request,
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

    const body = await req.json();
    if (body.confirm !== kelas.name) {
      return NextResponse.json(
        { error: "Nama kelas tidak cocok. Ketik nama kelas persis untuk konfirmasi." },
        { status: 400 }
      );
    }

    const t0 = Date.now();

    const result = await prisma.$transaction(async (tx) => {
      // Gather data — sequential on single tx connection
      const memberRows = await tx.kelasMember.findMany({
        where: { kelasId },
        select: { userId: true },
      });
      const memberUserIds = memberRows.map((m) => m.userId);

      const assignmentRows = await tx.soalAssignment.findMany({
        where: { kelasId },
        select: { soalId: true },
      });

      // Single groupBy instead of N+1 loop
      let orphanUserIds: string[] = [];
      if (memberUserIds.length > 0) {
        const membershipCounts = await tx.kelasMember.groupBy({
          by: ["userId"],
          where: { userId: { in: memberUserIds } },
          _count: { userId: true },
        });
        orphanUserIds = membershipCounts
          .filter((m) => m._count.userId === 1)
          .map((m) => m.userId);
      }
      const tGather = Date.now();

      // Delete research data
      const deletedEvents = await tx.studentEvent.deleteMany({
        where: { classId: kelasId },
      });
      const deletedActivities = await tx.studentActivity.deleteMany({
        where: { kelasId },
      });
      const tResearch = Date.now();

      // Clean up orphan user data
      let deletedSubmissions = 0;
      if (orphanUserIds.length > 0) {
        const orphanSubmissions = await tx.submission.findMany({
          where: { studentId: { in: orphanUserIds } },
          select: { id: true },
        });
        const orphanSubmissionIds = orphanSubmissions.map((s) => s.id);

        if (orphanSubmissionIds.length > 0) {
          await tx.milestoneProgress.deleteMany({
            where: { submissionId: { in: orphanSubmissionIds } },
          });
          await tx.rubricGrade.deleteMany({
            where: { submissionId: { in: orphanSubmissionIds } },
          });
          await tx.errorLog.deleteMany({
            where: { submissionId: { in: orphanSubmissionIds } },
          });
          const delSub = await tx.submission.deleteMany({
            where: { id: { in: orphanSubmissionIds } },
          });
          deletedSubmissions = delSub.count;
        }

        await tx.hint.deleteMany({
          where: {
            OR: [
              { senderId: { in: orphanUserIds } },
              { receiverId: { in: orphanUserIds } },
            ],
          },
        });
        await tx.syncLog.deleteMany({
          where: { userId: { in: orphanUserIds } },
        });
      }
      const tOrphan = Date.now();

      // Delete class structure
      await tx.soalAssignment.deleteMany({ where: { kelasId } });
      await tx.kelasMember.deleteMany({ where: { kelasId } });
      await tx.kelas.delete({ where: { id: kelasId } });

      // Delete orphan accounts
      if (orphanUserIds.length > 0) {
        await tx.user.deleteMany({
          where: { id: { in: orphanUserIds } },
        });
      }
      const tDone = Date.now();

      console.log(
        `[delete-kelas] "${kelas.name}" ` +
        `gather=${tGather - t0}ms research=${tResearch - tGather}ms ` +
        `orphan=${tOrphan - tResearch}ms structure=${tDone - tOrphan}ms ` +
        `total=${tDone - t0}ms`
      );

      return {
        members: memberUserIds.length,
        assignments: assignmentRows.length,
        events: deletedEvents.count,
        activities: deletedActivities.count,
        submissions: deletedSubmissions,
        accountsDeleted: orphanUserIds.length,
      };
    }, { maxWait: 10000, timeout: 60000 });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Delete kelas error:", error);
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : "Terjadi kesalahan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

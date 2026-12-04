import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";

export const maxDuration = 30;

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
      const memberRows = await tx.kelasMember.findMany({
        where: { kelasId },
        select: { userId: true },
      });
      const memberUserIds = memberRows.map((m) => m.userId);

      const assignmentRows = await tx.soalAssignment.findMany({
        where: { kelasId },
        select: { soalId: true },
      });
      const assignedSoalIds = assignmentRows.map((a) => a.soalId);

      // Find orphan users (no other class membership)
      const orphanUserIds: string[] = [];
      for (const uid of memberUserIds) {
        const otherCount = await tx.kelasMember.count({
          where: { userId: uid, NOT: { kelasId } },
        });
        if (otherCount === 0) orphanUserIds.push(uid);
      }

      // 1. Delete research events for this class
      const deletedEvents = await tx.studentEvent.deleteMany({
        where: { classId: kelasId },
      });

      // 2. Delete student activities for this class
      const deletedActivities = await tx.studentActivity.deleteMany({
        where: { kelasId },
      });

      // 3. For orphan users: clean up all their data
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

      // 4. Delete class structure
      await tx.soalAssignment.deleteMany({ where: { kelasId } });
      await tx.kelasMember.deleteMany({ where: { kelasId } });
      await tx.kelas.delete({ where: { id: kelasId } });

      // 5. Delete orphan user accounts
      if (orphanUserIds.length > 0) {
        await tx.user.deleteMany({
          where: { id: { in: orphanUserIds } },
        });
      }

      return {
        members: memberUserIds.length,
        assignments: assignedSoalIds.length,
        events: deletedEvents.count,
        activities: deletedActivities.count,
        submissions: deletedSubmissions,
        accountsDeleted: orphanUserIds.length,
      };
    }, { maxWait: 10000, timeout: 30000 });

    const elapsed = Date.now() - t0;
    console.log(
      `[delete-kelas] "${kelas.name}" ` +
      `members=${result.members} assignments=${result.assignments} ` +
      `events=${result.events} submissions=${result.submissions} ` +
      `accountsDeleted=${result.accountsDeleted} ${elapsed}ms`
    );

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

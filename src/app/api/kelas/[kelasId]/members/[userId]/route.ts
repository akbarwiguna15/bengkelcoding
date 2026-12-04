import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireGuru } from "@/lib/session";

export const maxDuration = 30;

function cleanNis(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function DELETE(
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
    });
    if (!member) {
      return NextResponse.json({ error: "Siswa tidak ditemukan di kelas ini" }, { status: 404 });
    }

    const t0 = Date.now();

    const result = await prisma.$transaction(async (tx) => {
      // Always delete events and activities for this student in this class
      const deletedEvents = await tx.studentEvent.deleteMany({
        where: { studentId: userId, classId: kelasId },
      });
      const deletedActivities = await tx.studentActivity.deleteMany({
        where: { userId, kelasId },
      });

      // Check if student is in other classes
      const otherCount = await tx.kelasMember.count({
        where: { userId, NOT: { kelasId } },
      });
      const isOrphan = otherCount === 0;

      // Remove membership
      await tx.kelasMember.delete({
        where: { kelasId_userId: { kelasId, userId } },
      });

      let deletedSubmissions = 0;
      let accountDeleted = false;

      if (isOrphan) {
        // Delete all submissions and their children
        const submissions = await tx.submission.findMany({
          where: { studentId: userId },
          select: { id: true },
        });
        const submissionIds = submissions.map((s) => s.id);

        if (submissionIds.length > 0) {
          await tx.milestoneProgress.deleteMany({
            where: { submissionId: { in: submissionIds } },
          });
          await tx.rubricGrade.deleteMany({
            where: { submissionId: { in: submissionIds } },
          });
          await tx.errorLog.deleteMany({
            where: { submissionId: { in: submissionIds } },
          });
          const delSub = await tx.submission.deleteMany({
            where: { id: { in: submissionIds } },
          });
          deletedSubmissions = delSub.count;
        }

        await tx.hint.deleteMany({
          where: {
            OR: [{ senderId: userId }, { receiverId: userId }],
          },
        });
        await tx.syncLog.deleteMany({ where: { userId } });

        // Delete remaining events/activities in other contexts
        await tx.studentEvent.deleteMany({ where: { studentId: userId } });
        await tx.studentActivity.deleteMany({ where: { userId } });

        await tx.user.delete({ where: { id: userId } });
        accountDeleted = true;
      }

      return {
        events: deletedEvents.count,
        activities: deletedActivities.count,
        submissions: deletedSubmissions,
        accountDeleted,
      };
    }, { maxWait: 10000, timeout: 30000 });

    const elapsed = Date.now() - t0;
    console.log(
      `[delete-member] kelas="${kelas.name}" userId=${userId} ` +
      `events=${result.events} submissions=${result.submissions} ` +
      `accountDeleted=${result.accountDeleted} ${elapsed}ms`
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("Delete member error:", error);
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : "Terjadi kesalahan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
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

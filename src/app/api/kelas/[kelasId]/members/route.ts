import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ kelasId: string }> }
) {
  try {
    const session = await getSession();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { kelasId } = await params;

    const members = await prisma.kelasMember.findMany({
      where: { kelasId },
      include: {
        user: { select: { id: true, name: true, email: true, username: true, nis: true } },
      },
      orderBy: { joinedAt: "asc" },
    });

    return NextResponse.json(members);
  } catch {
    return NextResponse.json({ error: "Terjadi kesalahan" }, { status: 500 });
  }
}

export async function POST() {
  return NextResponse.json(
    { error: "Gabung kelas mandiri tidak tersedia. Keanggotaan kelas ditentukan oleh guru." },
    { status: 403 }
  );
}

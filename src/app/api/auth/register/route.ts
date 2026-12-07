import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Pendaftaran mandiri tidak tersedia. Hubungi guru untuk dibuatkan akun." },
    { status: 403 }
  );
}

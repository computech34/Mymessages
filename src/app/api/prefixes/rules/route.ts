import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const rules = await prisma.prefixSeriesRule.findMany({
      orderBy: { seriesIdentifier: "asc" },
    });
    return NextResponse.json({ rules });
  } catch (error) {
    console.error("GET /api/prefixes/rules error:", error);
    return NextResponse.json(
      { error: "Failed to load series rules" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      seriesIdentifier?: string;
      pos1Mode?: string;
      pos1Step?: number;
      pos1Min?: string;
      pos1Max?: string;
      pos2Mode?: string;
      pos2Step?: number;
      pos2Min?: string;
      pos2Max?: string;
      pos3Mode?: string;
      pos3Step?: number;
      pos3Min?: string;
      pos3Max?: string;
      nextSeries?: string | null;
      transitionStartPrefix?: string | null;
    };

    const seriesIdentifier = body.seriesIdentifier?.trim();
    if (!seriesIdentifier) {
      return NextResponse.json(
        { error: "seriesIdentifier is required." },
        { status: 400 }
      );
    }

    const updated = await prisma.prefixSeriesRule.upsert({
      where: { seriesIdentifier },
      update: {
        ...(body.pos1Mode ? { pos1Mode: body.pos1Mode } : {}),
        ...(body.pos1Step !== undefined ? { pos1Step: Number(body.pos1Step) } : {}),
        ...(body.pos1Min ? { pos1Min: body.pos1Min.toUpperCase() } : {}),
        ...(body.pos1Max ? { pos1Max: body.pos1Max.toUpperCase() } : {}),
        ...(body.pos2Mode ? { pos2Mode: body.pos2Mode } : {}),
        ...(body.pos2Step !== undefined ? { pos2Step: Number(body.pos2Step) } : {}),
        ...(body.pos2Min ? { pos2Min: body.pos2Min.toUpperCase() } : {}),
        ...(body.pos2Max ? { pos2Max: body.pos2Max.toUpperCase() } : {}),
        ...(body.pos3Mode ? { pos3Mode: body.pos3Mode } : {}),
        ...(body.pos3Step !== undefined ? { pos3Step: Number(body.pos3Step) } : {}),
        ...(body.pos3Min ? { pos3Min: body.pos3Min.toUpperCase() } : {}),
        ...(body.pos3Max ? { pos3Max: body.pos3Max.toUpperCase() } : {}),
        ...(body.nextSeries !== undefined ? { nextSeries: body.nextSeries || null } : {}),
        ...(body.transitionStartPrefix !== undefined
          ? {
              transitionStartPrefix: body.transitionStartPrefix
                ? body.transitionStartPrefix.toUpperCase()
                : null,
            }
          : {}),
      },
      create: {
        seriesIdentifier,
        pos1Mode: body.pos1Mode || "FIXED",
        pos1Step: Number(body.pos1Step ?? 0),
        pos1Min: (body.pos1Min || "A").toUpperCase(),
        pos1Max: (body.pos1Max || "Z").toUpperCase(),
        pos2Mode: body.pos2Mode || "ALPHA_INC",
        pos2Step: Number(body.pos2Step ?? 1),
        pos2Min: (body.pos2Min || "A").toUpperCase(),
        pos2Max: (body.pos2Max || "Z").toUpperCase(),
        pos3Mode: body.pos3Mode || "NUM_INC",
        pos3Step: Number(body.pos3Step ?? 1),
        pos3Min: (body.pos3Min || "1").toUpperCase(),
        pos3Max: (body.pos3Max || "9").toUpperCase(),
        nextSeries: body.nextSeries || null,
        transitionStartPrefix: body.transitionStartPrefix
          ? body.transitionStartPrefix.toUpperCase()
          : null,
      },
    });

    return NextResponse.json({ rule: updated });
  } catch (error) {
    console.error("PATCH /api/prefixes/rules error:", error);
    return NextResponse.json(
      { error: "Failed to save series rule" },
      { status: 500 }
    );
  }
}

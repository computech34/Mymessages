import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  addDaysToCalendarDate,
  computeNextPrefix,
  isValidThreeCharPrefix,
  type PositionMode,
} from "@/lib/prefix-engine";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      action?: "approve" | "reject" | "correct";
      prefix?: string;
      seriesIdentifier?: string;
      notes?: string;
    };

    const existing = await prisma.dailyPrefix.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Daily prefix record not found" },
        { status: 404 }
      );
    }

    if (body.action === "approve") {
      const updated = await prisma.dailyPrefix.update({
        where: { id },
        data: {
          status: "confirmed",
          notes: body.notes?.trim() || "Approved by administrator",
        },
      });
      await prisma.prefixTransitionHistory.create({
        data: {
          calendarDate: existing.calendarDate,
          previousPrefix: existing.prefix,
          newPrefix: existing.prefix,
          action: "APPROVED",
          seriesIdentifier: existing.seriesIdentifier,
          reason: body.notes?.trim() || "Predicted prefix approved",
        },
      });
      return NextResponse.json({ prefix: updated });
    }

    if (body.action === "reject") {
      // Recalculate from previous day or reset to predicted
      const prevDate = addDaysToCalendarDate(existing.calendarDate, -1);
      const prev = await prisma.dailyPrefix.findUnique({
        where: { calendarDate: prevDate },
      });
      const rule = await prisma.prefixSeriesRule.findUnique({
        where: { seriesIdentifier: prev?.seriesIdentifier || existing.seriesIdentifier },
      });

      let replacementPrefix = existing.prefix;
      let replacementSeries = existing.seriesIdentifier;

      if (body.prefix && isValidThreeCharPrefix(body.prefix.trim().toUpperCase())) {
        replacementPrefix = body.prefix.trim().toUpperCase();
      } else if (prev && rule) {
        const computed = computeNextPrefix(prev.prefix, {
          ...rule,
          pos1Mode: rule.pos1Mode as PositionMode,
          pos2Mode: rule.pos2Mode as PositionMode,
          pos3Mode: rule.pos3Mode as PositionMode,
        });
        replacementPrefix = computed.nextPrefix;
        replacementSeries = computed.nextSeriesIdentifier;
      }

      const updated = await prisma.dailyPrefix.update({
        where: { id },
        data: {
          prefix: replacementPrefix,
          seriesIdentifier: replacementSeries,
          status: "predicted",
          notes: body.notes?.trim() || "Rejected and recalculated",
        },
      });

      await prisma.prefixTransitionHistory.create({
        data: {
          calendarDate: existing.calendarDate,
          previousPrefix: existing.prefix,
          newPrefix: replacementPrefix,
          action: "REJECTED",
          seriesIdentifier: replacementSeries,
          reason: body.notes?.trim() || "Predicted prefix rejected by administrator",
        },
      });
      return NextResponse.json({ prefix: updated });
    }

    // Manual correction
    const corrected = body.prefix?.trim().toUpperCase();
    if (!corrected || !isValidThreeCharPrefix(corrected)) {
      return NextResponse.json(
        { error: "Corrected prefix must be 3 uppercase alphanumeric characters." },
        { status: 400 }
      );
    }

    const updated = await prisma.dailyPrefix.update({
      where: { id },
      data: {
        prefix: corrected,
        status: "confirmed",
        seriesIdentifier: body.seriesIdentifier?.trim() || existing.seriesIdentifier,
        notes: body.notes?.trim() || "Manually corrected by administrator",
      },
    });

    await prisma.prefixTransitionHistory.create({
      data: {
        calendarDate: existing.calendarDate,
        previousPrefix: existing.prefix,
        newPrefix: corrected,
        action: "MANUAL_OVERRIDE",
        seriesIdentifier: updated.seriesIdentifier,
        reason: body.notes?.trim() || "Manual prefix correction",
      },
    });

    return NextResponse.json({ prefix: updated });
  } catch (error) {
    console.error("PATCH /api/prefixes/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update daily prefix" },
      { status: 500 }
    );
  }
}

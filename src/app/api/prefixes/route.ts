import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_TIMEZONE,
  analyzePrefixHistory,
  ensureDailyPrefixForDate,
  ensureUpcomingPredictions,
  getNairobiDateString,
  isValidThreeCharPrefix,
} from "@/lib/prefix-engine";

export async function GET() {
  try {
    const todayDate = getNairobiDateString();
    const todayPrefix = await ensureDailyPrefixForDate(todayDate);
    await ensureUpcomingPredictions(5);

    const [prefixes, rules, history, recentReferences] = await Promise.all([
      prisma.dailyPrefix.findMany({
        orderBy: { calendarDate: "asc" },
      }),
      prisma.prefixSeriesRule.findMany({
        orderBy: { seriesIdentifier: "asc" },
      }),
      prisma.prefixTransitionHistory.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.referenceRecord.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    const progressionAnalysis = analyzePrefixHistory(prefixes);

    return NextResponse.json({
      timezone: DEFAULT_TIMEZONE,
      todayDate,
      todayPrefix,
      prefixes,
      progressionAnalysis,
      rules,
      history,
      recentReferences,
    });
  } catch (error) {
    console.error("GET /api/prefixes error:", error);
    return NextResponse.json(
      { error: "Failed to load daily prefixes" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      calendarDate?: string;
      prefix?: string;
      status?: "observed" | "predicted" | "confirmed";
      seriesIdentifier?: string;
      notes?: string;
    };

    const calendarDate = body.calendarDate?.trim();
    const prefix = body.prefix?.trim().toUpperCase();

    if (!calendarDate || !/^\d{4}-\d{2}-\d{2}$/.test(calendarDate)) {
      return NextResponse.json(
        { error: "Valid calendarDate (YYYY-MM-DD) is required." },
        { status: 400 }
      );
    }

    if (!prefix || !isValidThreeCharPrefix(prefix)) {
      return NextResponse.json(
        { error: "Prefix must be exactly 3 uppercase alphanumeric characters." },
        { status: 400 }
      );
    }

    const existing = await prisma.dailyPrefix.findUnique({
      where: { calendarDate },
    });

    const seriesIdentifier =
      body.seriesIdentifier?.trim() || existing?.seriesIdentifier || "V-SERIES";
    const status = body.status || "confirmed";

    const updated = await prisma.dailyPrefix.upsert({
      where: { calendarDate },
      update: {
        prefix,
        status,
        seriesIdentifier,
        notes: body.notes?.trim() || "Manually configured",
      },
      create: {
        calendarDate,
        prefix,
        status,
        seriesIdentifier,
        isActive: true,
        notes: body.notes?.trim() || "Manually configured",
      },
    });

    await prisma.prefixTransitionHistory.create({
      data: {
        calendarDate,
        previousPrefix: existing?.prefix ?? null,
        newPrefix: prefix,
        action: "MANUAL_OVERRIDE",
        seriesIdentifier,
        reason: body.notes?.trim() || "Administrator manual configuration",
      },
    });

    return NextResponse.json({ prefix: updated }, { status: 201 });
  } catch (error) {
    console.error("POST /api/prefixes error:", error);
    return NextResponse.json(
      { error: "Failed to save daily prefix" },
      { status: 500 }
    );
  }
}

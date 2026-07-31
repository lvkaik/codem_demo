/**
 * 间隔重复算法 SM-2 变体 — 每日回顾推荐
 * 实现 SuperMemo-2 算法，每日推送 3-5 条待复习文档
 */

import { prisma } from "@/lib/db";
import { stripHtml } from "@/lib/vector-search";

// ============================================================
// SM-2 算法核心
// ============================================================

/** SM-2 计算下次复习间隔
 * @param quality 0-5 评分（0=完全忘记，5=完美记住）
 * @param repetitions 已复习次数
 * @param easeFactor 难度系数（默认2.5）
 * @returns { interval, easeFactor, repetitions }
 */
export function sm2Calculate(
  quality: number,
  repetitions: number,
  easeFactor: number,
): { interval: number; easeFactor: number; repetitions: number } {
  // 确保 quality 在 0-5
  const q = Math.max(0, Math.min(5, quality));

  if (q < 3) {
    // 答错：重置
    return { interval: 1, easeFactor: Math.max(1.3, easeFactor - 0.2), repetitions: 0 };
  }

  // 答对：递增间隔
  const newReps = repetitions + 1;
  let interval: number;
  if (newReps === 1) interval = 1;
  else if (newReps === 2) interval = 3;
  else interval = Math.round(interval * easeFactor);

  // 更新 ease factor
  const newEF = Math.max(1.3, easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));

  return { interval, easeFactor: newEF, repetitions: newReps };
}

/** 初始化文档的复习计划 */
export async function initReviewItem(documentId: string): Promise<void> {
  const existing = await prisma.reviewItem.findUnique({
    where: { documentId },
  });
  if (existing) return;

  await prisma.reviewItem.create({
    data: {
      documentId,
      easeFactor: 2.5,
      interval: 1,
      repetitions: 0,
      nextReviewDate: new Date(),
      quality: 3,
    },
  });
}

/** 获取今日待复习文档（3-5 条） */
export async function getTodayReviews(limit = 5): Promise<
  Array<{
    reviewItemId: string;
    documentId: string;
    title: string;
    snippet: string;
    easeFactor: number;
    interval: number;
    repetitions: number;
    overdue: boolean;
  }>
> {
  const now = new Date();
  const reviews = await prisma.reviewItem.findMany({
    where: { nextReviewDate: { lte: now } },
    orderBy: { nextReviewDate: "asc" },
    take: limit * 2,
    include: {
      document: { select: { id: true, title: true, content: true } },
    },
  });

  return reviews.slice(0, limit).map((r) => {
    const overdue = r.nextReviewDate.getTime() < now.getTime() - 86400000;
    return {
      reviewItemId: r.id,
      documentId: r.documentId,
      title: r.document.title,
      snippet: stripHtml(r.document.content).slice(0, 200),
      easeFactor: r.easeFactor,
      interval: r.interval,
      repetitions: r.repetitions,
      overdue,
    };
  });
}

/** 提交复习评分 */
export async function submitReview(
  reviewItemId: string,
  quality: number,
): Promise<{ nextReviewDate: Date; interval: number }> {
  const item = await prisma.reviewItem.findUnique({ where: { id: reviewItemId } });
  if (!item) throw new Error("复习项不存在");

  const { interval, easeFactor, repetitions } = sm2Calculate(
    quality,
    item.repetitions,
    item.easeFactor,
  );

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + interval);

  await prisma.reviewItem.update({
    where: { id: reviewItemId },
    data: {
      easeFactor,
      interval,
      repetitions,
      quality,
      nextReviewDate: nextDate,
      lastReviewDate: new Date(),
    },
  });

  return { nextReviewDate: nextDate, interval };
}

/** 获取复习统计 */
export async function getReviewStats(): Promise<{
  todayCount: number;
  totalReviewed: number;
  averageEase: number;
  streak: number;
}> {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const todayCount = await prisma.reviewItem.count({
    where: { nextReviewDate: { lte: now } },
  });

  const totalReviewed = await prisma.reviewItem.count({
    where: { lastReviewDate: { not: null } },
  });

  const items = await prisma.reviewItem.findMany();
  const averageEase = items.length > 0
    ? items.reduce((sum, i) => sum + i.easeFactor, 0) / items.length
    : 2.5;

  // 连续复习天数（简单实现：看最近7天有多少天复习过）
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const recentReviews = await prisma.reviewItem.findMany({
    where: { lastReviewDate: { gte: sevenDaysAgo } },
    select: { lastReviewDate: true },
  });
  const reviewDays = new Set(
    recentReviews
      .filter((r) => r.lastReviewDate)
      .map((r) => {
        const d = r.lastReviewDate!;
        return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      }),
  );
  const streak = reviewDays.size;

  return { todayCount, totalReviewed, averageEase, streak };
}

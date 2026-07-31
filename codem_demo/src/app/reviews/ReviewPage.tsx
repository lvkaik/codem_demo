"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";

interface ReviewItem {
  reviewItemId: string;
  documentId: string;
  title: string;
  snippet: string;
  easeFactor: number;
  interval: number;
  repetitions: number;
  overdue: boolean;
}

interface ReviewStats {
  todayCount: number;
  totalReviewed: number;
  averageEase: number;
  streak: number;
}

const QUALITY_OPTIONS = [
  { value: 0, label: "完全忘记", color: "bg-red-500", emoji: "😵" },
  { value: 2, label: "模糊记得", color: "bg-orange-500", emoji: "😕" },
  { value: 3, label: "费力想起", color: "bg-yellow-500", emoji: "🤔" },
  { value: 4, label: "轻松记得", color: "bg-green-500", emoji: "🙂" },
  { value: 5, label: "完美记住", color: "bg-blue-500", emoji: "😎" },
];

export function ReviewPage() {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  const loadReviews = useCallback(async () => {
    const [reviewRes, statsRes] = await Promise.all([
      fetch("/api/reviews").then((r) => r.json()),
      fetch("/api/reviews?action=stats").then((r) => r.json()),
    ]);
    setReviews(reviewRes.reviews || []);
    setStats(statsRes);
    setCurrentIndex(0);
    setShowAnswer(false);
    setCompleted(false);
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleSubmit = useCallback(async (quality: number) => {
    const current = reviews[currentIndex];
    if (!current) return;
    setSubmitting(true);
    await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "submit", review_item_id: current.reviewItemId, quality }),
    });

    if (currentIndex + 1 >= reviews.length) {
      setCompleted(true);
    } else {
      setCurrentIndex((i) => i + 1);
      setShowAnswer(false);
    }
    setSubmitting(false);
  }, [reviews, currentIndex]);

  const current = reviews[currentIndex];

  if (completed) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-center">
        <p className="text-4xl mb-4">🎉</p>
        <h2 className="text-lg font-medium text-gray-900 mb-2">今日复习完成！</h2>
        <p className="text-sm text-gray-500 mb-4">已复习 {reviews.length} 条文档</p>
        <button
          onClick={loadReviews}
          className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          刷新
        </button>
      </div>
    );
  }

  if (reviews.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 py-12 text-center">
        <p className="text-4xl mb-3">📚</p>
        <p className="text-sm text-gray-400 mb-2">今日没有待复习的文档</p>
        <button
          onClick={async () => {
            await fetch("/api/reviews", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "init_all" }),
            });
            loadReviews();
          }}
          className="rounded-md border border-gray-300 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
        >
          为所有文档初始化复习计划
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 统计信息 */}
      {stats && (
        <div className="grid grid-cols-4 gap-3">
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-center">
            <p className="text-2xl font-bold text-blue-600">{stats.todayCount}</p>
            <p className="text-xs text-gray-500">待复习</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-center">
            <p className="text-2xl font-bold text-green-600">{stats.totalReviewed}</p>
            <p className="text-xs text-gray-500">已复习</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-center">
            <p className="text-2xl font-bold text-orange-600">{stats.streak}</p>
            <p className="text-xs text-gray-500">连续天数</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-3 text-center">
            <p className="text-2xl font-bold text-purple-600">{stats.averageEase.toFixed(1)}</p>
            <p className="text-xs text-gray-500">平均难度</p>
          </div>
        </div>
      )}

      {/* 进度 */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all"
            style={{ width: `${(currentIndex / reviews.length) * 100}%` }}
          />
        </div>
        <span className="text-xs text-gray-500">{currentIndex + 1} / {reviews.length}</span>
      </div>

      {/* 复习卡片 */}
      {current && (
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <Link
              href={`/documents/${current.documentId}`}
              className="text-lg font-medium text-gray-900 hover:text-blue-600"
            >
              {current.title}
            </Link>
            {current.overdue && (
              <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-600">逾期</span>
            )}
          </div>

          {/* 提示信息 */}
          <div className="mb-4 flex items-center gap-4 text-xs text-gray-400">
            <span>已复习 {current.repetitions} 次</span>
            <span>间隔 {current.interval} 天</span>
            <span>难度 {current.easeFactor.toFixed(1)}</span>
          </div>

          {/* 内容预览 */}
          {!showAnswer ? (
            <div className="py-8 text-center">
              <p className="text-sm text-gray-500 mb-4">回忆一下这篇文档的内容...</p>
              <button
                onClick={() => setShowAnswer(true)}
                className="rounded-md bg-gray-100 px-6 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
              >
                显示内容
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-md bg-gray-50 p-4 text-sm text-gray-700">
                {current.snippet}
              </div>

              {/* 评分按钮 */}
              <div>
                <p className="mb-2 text-xs text-gray-500">你对这篇文档的熟悉程度？</p>
                <div className="grid grid-cols-5 gap-2">
                  {QUALITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => handleSubmit(opt.value)}
                      disabled={submitting}
                      className={`rounded-md ${opt.color} px-2 py-3 text-center text-white transition-opacity hover:opacity-90 disabled:opacity-50`}
                    >
                      <div className="text-lg">{opt.emoji}</div>
                      <div className="mt-1 text-xs">{opt.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

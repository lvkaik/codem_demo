import { NextRequest, NextResponse } from "next/server";
import { ragAnswer, createChatSession, getChatHistory, saveChatMessage, listChatSessions, deleteChatSession } from "@/lib/rag-engine";

/** GET /api/chat — 列出对话会话 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

  if (action === "list") {
    const sessions = await listChatSessions();
    return NextResponse.json({ sessions });
  }

  if (action === "history") {
    const sessionId = searchParams.get("session_id");
    if (!sessionId) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "session_id 不能为空" } },
        { status: 400 },
      );
    }
    const messages = await getChatHistory(sessionId);
    return NextResponse.json({ messages });
  }

  return NextResponse.json({ error: { code: "BAD_REQUEST", message: "未知 action" } }, { status: 400 });
}

/** POST /api/chat — 提问 / 创建会话 / 删除会话 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { action } = body as { action?: string };

  // 创建会话
  if (action === "create_session") {
    const { title, folder_filter, tag_filter } = body as {
      title?: string; folder_filter?: string; tag_filter?: string;
    };
    const sessionId = await createChatSession(
      title || "新对话",
      null,
      folder_filter || null,
      tag_filter || null,
    );
    return NextResponse.json({ sessionId }, { status: 201 });
  }

  // 删除会话
  if (action === "delete_session") {
    const { session_id } = body as { session_id?: string };
    if (!session_id) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "session_id 不能为空" } },
        { status: 400 },
      );
    }
    await deleteChatSession(session_id);
    return NextResponse.json({ success: true });
  }

  // 提问（RAG 问答）
  const { session_id, question, folder_filter, tag_filter } = body as {
    session_id?: string; question?: string; folder_filter?: string; tag_filter?: string;
  };

  if (!question || !question.trim()) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "question 不能为空" } },
      { status: 400 },
    );
  }

  // 自动创建会话（如果未指定）
  let sid = session_id;
  if (!sid) {
    sid = await createChatSession(
      question.slice(0, 30),
      null,
      folder_filter || null,
      tag_filter || null,
    );
  }

  // 获取历史对话
  const history = await getChatHistory(sid);

  // 保存用户消息
  await saveChatMessage(sid, "user", question);

  // RAG 回答
  const result = await ragAnswer(
    question,
    { sessionId: sid, folderFilter: folder_filter || null, tagFilter: tag_filter || null },
    history,
  );

  // 保存助手回答
  await saveChatMessage(
    sid,
    "assistant",
    result.answer,
    JSON.stringify(result.sources),
    result.confidence,
  );

  return NextResponse.json({
    sessionId: sid,
    answer: result.answer,
    sources: result.sources,
    confidence: result.confidence,
    confidenceLevel: result.confidenceLevel,
    isInsufficient: result.isInsufficient,
  });
}

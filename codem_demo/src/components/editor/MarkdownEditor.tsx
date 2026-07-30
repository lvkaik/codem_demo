"use client";

import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { useEffect, useRef } from "react";
import { editorExtensions } from "@/lib/extensions";
import { cn } from "@/lib/utils";

interface MarkdownEditorProps {
  content: string;
  onChange: (html: string) => void;
  className?: string;
}

/**
 * Tiptap 富文本编辑器组件
 * 支持 GFM 语法、代码高亮、表格、任务列表、实时预览
 */
export function MarkdownEditor({ content, onChange, className }: MarkdownEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions: editorExtensions,
    content,
    immediatelyRender: false, // SSR 兼容
    onUpdate({ editor }) {
      onChangeRef.current(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: cn(
          "prose prose-sm max-w-none min-h-[400px] px-4 py-3",
          "focus:outline-none",
          className,
        ),
      },
    },
  });

  // 外部 content 变化时同步到编辑器（如切换文档）
  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content, false);
    }
  }, [content, editor]);

  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

/** 工具栏 */
function Toolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return null;

  const btn = (active: boolean) =>
    cn(
      "px-2 py-1 text-sm rounded transition-colors",
      active
        ? "bg-gray-200 text-gray-900"
        : "text-gray-600 hover:bg-gray-100",
    );

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-gray-200 px-3 py-2 bg-gray-50">
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={btn(editor.isActive("bold"))}
        title="粗体"
      >
        B
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={btn(editor.isActive("italic"))}
        title="斜体"
      >
        <em>I</em>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleStrike().run()}
        className={btn(editor.isActive("strike"))}
        title="删除线"
      >
        <s>S</s>
      </button>

      <Divider />

      <button
        type="button"
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        className={btn(editor.isActive("heading", { level: 1 }))}
        title="标题 1"
      >
        H1
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        className={btn(editor.isActive("heading", { level: 2 }))}
        title="标题 2"
      >
        H2
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        className={btn(editor.isActive("heading", { level: 3 }))}
        title="标题 3"
      >
        H3
      </button>

      <Divider />

      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        className={btn(editor.isActive("bulletList"))}
        title="无序列表"
      >
        •
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        className={btn(editor.isActive("orderedList"))}
        title="有序列表"
      >
        1.
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleTaskList().run()}
        className={btn(editor.isActive("taskList"))}
        title="任务列表"
      >
        ☑
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        className={btn(editor.isActive("blockquote"))}
        title="引用"
      >
        ❝
      </button>

      <Divider />

      <button
        type="button"
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        className={btn(editor.isActive("codeBlock"))}
        title="代码块"
      >
        {"</>"}
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleCode().run()}
        className={btn(editor.isActive("code"))}
        title="行内代码"
      >
        code
      </button>

      <Divider />

      <button
        type="button"
        onClick={() => {
          const url = window.prompt("链接地址：");
          if (url) editor.chain().focus().setLink({ href: url }).run();
        }}
        className={btn(editor.isActive("link"))}
        title="插入链接"
      >
        🔗
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        title="插入表格"
        className="px-2 py-1 text-sm rounded text-gray-600 hover:bg-gray-100 transition-colors"
      >
        📊
      </button>

      <Divider />

      <button
        type="button"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        className="px-2 py-1 text-sm rounded text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-30"
        title="撤销"
      >
        ↶
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        className="px-2 py-1 text-sm rounded text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-30"
        title="重做"
      >
        ↷
      </button>
    </div>
  );
}

function Divider() {
  return <span className="w-px h-5 bg-gray-300 mx-1" />;
}

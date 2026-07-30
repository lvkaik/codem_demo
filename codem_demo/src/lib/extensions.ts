/**
 * Tiptap 编辑器扩展配置
 * 支持 GFM 语法：标题、列表、引用、代码块（高亮）、表格、任务列表、链接、删除线
 */

import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight, common } from "lowlight";

/** 低亮实例，注册常用语言 */
const lowlight = createLowlight(common);

/** 编辑器使用的全部扩展 */
export const editorExtensions = [
  StarterKit.configure({
    codeBlock: false, // 用 CodeBlockLowlight 替代
  }),
  Link.configure({
    openOnClick: false,
    HTMLAttributes: {
      class: "text-blue-600 underline",
    },
  }),
  Table.configure({
    resizable: true,
    HTMLAttributes: {
      class: "border-collapse border border-gray-300",
    },
  }),
  TableRow.configure({
    HTMLAttributes: {
      class: "border border-gray-300",
    },
  }),
  TableCell.configure({
    HTMLAttributes: {
      class: "border border-gray-300 px-3 py-1.5",
    },
  }),
  TableHeader.configure({
    HTMLAttributes: {
      class: "border border-gray-300 px-3 py-1.5 bg-gray-100 font-semibold",
    },
  }),
  TaskList.configure({
    HTMLAttributes: {
      class: "list-none pl-0",
    },
  }),
  TaskItem.configure({
    nested: true,
  }),
  CodeBlockLowlight.configure({
    lowlight,
    defaultLanguage: "plaintext",
  }),
];

export { lowlight };

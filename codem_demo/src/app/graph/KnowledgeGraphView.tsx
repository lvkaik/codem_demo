"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Link from "next/link";

interface GraphNode {
  id: string;
  title: string;
  folderId: string | null;
  degree: number;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  strength: number;
  isAuto: boolean;
}

interface RelationTypeDef {
  key: string;
  label: string;
  color: string;
  desc: string;
}

interface KnowledgeGraphViewProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  relationTypes: RelationTypeDef[];
}

const TYPE_COLORS: Record<string, string> = {
  related: "#6366f1",
  extends: "#10b981",
  contradicts: "#ef4444",
  supports: "#f59e0b",
};

const TYPE_LABELS: Record<string, string> = {
  related: "相关",
  extends: "延伸",
  contradicts: "矛盾",
  supports: "支持",
};

/** 力导向图可视化组件 — SVG 实现，支持缩放/拖拽 */
export function KnowledgeGraphView({ nodes: initialNodes, edges, relationTypes }: KnowledgeGraphViewProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [draggingNode, setDraggingNode] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [lastMouse, setLastMouse] = useState({ x: 0, y: 0 });
  const animRef = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);

  const W = 800;
  const H = 500;

  // 初始化节点位置（圆形排列）
  useEffect(() => {
    const initialized = initialNodes.map((n, i) => {
      const angle = (i / initialNodes.length) * 2 * Math.PI;
      const radius = Math.min(W, H) * 0.35;
      return {
        ...n,
        x: W / 2 + radius * Math.cos(angle),
        y: H / 2 + radius * Math.sin(angle),
        vx: 0,
        vy: 0,
      };
    });
    setNodes(initialized);
  }, [initialNodes]);

  // 力导向模拟
  useEffect(() => {
    if (nodes.length === 0) return;

    const simulate = () => {
      setNodes((prev) => {
        const next = prev.map((n) => ({ ...n }));
        const nodeMap = new Map(next.map((n) => [n.id, n]));

        // 斥力（节点间排斥）
        for (let i = 0; i < next.length; i++) {
          for (let j = i + 1; j < next.length; j++) {
            const dx = (next[j].x ?? 0) - (next[i].x ?? 0);
            const dy = (next[j].y ?? 0) - (next[i].y ?? 0);
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const force = 5000 / (dist * dist);
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            next[i].vx = (next[i].vx ?? 0) - fx;
            next[i].vy = (next[i].vy ?? 0) - fy;
            next[j].vx = (next[j].vx ?? 0) + fx;
            next[j].vy = (next[j].vy ?? 0) + fy;
          }
        }

        // 引力（边连接的节点吸引）
        for (const e of edges) {
          const s = nodeMap.get(e.source);
          const t = nodeMap.get(e.target);
          if (!s || !t) continue;
          const dx = (t.x ?? 0) - (s.x ?? 0);
          const dy = (t.y ?? 0) - (s.y ?? 0);
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const targetDist = 120;
          const force = (dist - targetDist) * 0.05;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          s.vx = (s.vx ?? 0) + fx;
          s.vy = (s.vy ?? 0) + fy;
          t.vx = (t.vx ?? 0) - fx;
          t.vy = (t.vy ?? 0) - fy;
        }

        // 中心引力 + 阻尼 + 更新位置
        for (const n of next) {
          if (n.id === draggingNode) continue;
          const cx = (n.x ?? W / 2) - W / 2;
          const cy = (n.y ?? H / 2) - H / 2;
          n.vx = (n.vx ?? 0) * 0.85 - cx * 0.001;
          n.vy = (n.vy ?? 0) * 0.85 - cy * 0.001;
          n.x = (n.x ?? 0) + (n.vx ?? 0);
          n.y = (n.y ?? 0) + (n.vy ?? 0);
          // 边界约束
          n.x = Math.max(30, Math.min(W - 30, n.x ?? 0));
          n.y = Math.max(30, Math.min(H - 30, n.y ?? 0));
        }
        return next;
      });
      animRef.current = requestAnimationFrame(simulate);
    };

    animRef.current = requestAnimationFrame(simulate);
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [edges, draggingNode]);

  // 鼠标事件处理
  const handleMouseDown = useCallback((e: React.MouseEvent, nodeId?: string) => {
    e.stopPropagation();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    setLastMouse({ x: mx, y: my });
    if (nodeId) {
      setDraggingNode(nodeId);
      setSelectedNode(nodeId);
    } else {
      setIsPanning(true);
      setSelectedNode(null);
    }
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const dx = mx - lastMouse.x;
    const dy = my - lastMouse.y;

    if (draggingNode) {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === draggingNode
            ? { ...n, x: (n.x ?? 0) + dx / zoom, y: (n.y ?? 0) + dy / zoom, vx: 0, vy: 0 }
            : n,
        ),
      );
    } else if (isPanning) {
      setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
    }
    setLastMouse({ x: mx, y: my });
  }, [draggingNode, isPanning, lastMouse, zoom]);

  const handleMouseUp = useCallback(() => {
    setDraggingNode(null);
    setIsPanning(false);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom((z) => Math.max(0.3, Math.min(3, z * delta)));
  }, []);

  const handleAutoDetect = useCallback(async () => {
    await fetch("/api/relations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "auto_detect", threshold: 0.7 }),
    });
    window.location.reload();
  }, []);

  const handleDeleteRelation = useCallback(async (relationId: string) => {
    await fetch(`/api/relations?id=${relationId}`, { method: "DELETE" });
    window.location.reload();
  }, []);

  const selectedRelations = selectedNode
    ? edges.filter((e) => e.source === selectedNode || e.target === selectedNode)
    : [];

  return (
    <div className="space-y-4">
      {/* 工具栏 */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleAutoDetect}
          className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
        >
          🔍 自动检测关联
        </button>
        <button
          onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
          className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
        >
          重置视图
        </button>
        <span className="text-xs text-gray-400">缩放: {(zoom * 100).toFixed(0)}%</span>
        <div className="flex items-center gap-2 ml-auto">
          {relationTypes.map((rt) => (
            <span key={rt.key} className="flex items-center gap-1 text-xs text-gray-500">
              <span className="inline-block w-3 h-0.5" style={{ backgroundColor: TYPE_COLORS[rt.key] }} />
              {rt.label}
            </span>
          ))}
        </div>
      </div>

      <div className="flex gap-4">
        {/* 图谱区域 */}
        <div className="flex-1 rounded-lg border border-gray-200 bg-white overflow-hidden">
          <svg
            ref={svgRef}
            width="100%"
            height="500"
            viewBox={`0 0 ${W} ${H}`}
            onMouseDown={(e) => handleMouseDown(e)}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            style={{ cursor: draggingNode ? "grabbing" : isPanning ? "grabbing" : "grab" }}
          >
            <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
              {/* 边 */}
              {edges.map((e) => {
                const s = nodes.find((n) => n.id === e.source);
                const t = nodes.find((n) => n.id === e.target);
                if (!s?.x || !t?.x) return null;
                const midX = ((s.x ?? 0) + (t.x ?? 0)) / 2;
                const midY = ((s.y ?? 0) + (t.y ?? 0)) / 2;
                const color = TYPE_COLORS[e.type] || "#999";
                const isSelected = selectedNode && (e.source === selectedNode || e.target === selectedNode);
                return (
                  <g key={e.id} opacity={selectedNode && !isSelected ? 0.15 : 1}>
                    <line
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={color}
                      strokeWidth={Math.max(1, e.strength * 3)}
                      strokeDasharray={e.isAuto ? "4 2" : "none"}
                    />
                    <text
                      x={midX}
                      y={midY}
                      textAnchor="middle"
                      fontSize="9"
                      fill={color}
                      opacity={0.7}
                    >
                      {TYPE_LABELS[e.type] || e.type}
                    </text>
                  </g>
                );
              })}

              {/* 节点 */}
              {nodes.map((n) => {
                const r = Math.max(12, Math.min(30, 12 + n.degree * 3));
                const isSelected = n.id === selectedNode;
                return (
                  <g
                    key={n.id}
                    transform={`translate(${n.x ?? 0},${n.y ?? 0})`}
                    onMouseDown={(e) => handleMouseDown(e, n.id)}
                    style={{ cursor: "pointer" }}
                  >
                    <circle
                      r={r}
                      fill={isSelected ? "#3b82f6" : "#6366f1"}
                      fillOpacity={0.2}
                      stroke={isSelected ? "#3b82f6" : "#6366f1"}
                      strokeWidth="2"
                    />
                    <text
                      textAnchor="middle"
                      dy="0.35em"
                      fontSize="10"
                      fill="#374151"
                      className="pointer-events-none"
                    >
                      {n.title.length > 8 ? n.title.slice(0, 8) + "…" : n.title}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* 侧边栏：选中节点的关联详情 */}
        {selectedNode && (
          <div className="w-64 rounded-lg border border-gray-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-medium text-gray-900">
              {nodes.find((n) => n.id === selectedNode)?.title}
            </h3>
            <p className="mb-3 text-xs text-gray-500">
              共 {selectedRelations.length} 条关联
            </p>
            {selectedRelations.length === 0 ? (
              <p className="text-xs text-gray-400">暂无关联</p>
            ) : (
              <div className="space-y-2">
                {selectedRelations.map((r) => {
                  const otherId = r.source === selectedNode ? r.target : r.source;
                  const otherNode = nodes.find((n) => n.id === otherId);
                  return (
                    <div key={r.id} className="rounded border border-gray-100 p-2">
                      <div className="flex items-center justify-between">
                        <Link
                          href={`/documents/${otherId}`}
                          className="text-sm text-blue-600 hover:underline"
                        >
                          {otherNode?.title || "未知文档"}
                        </Link>
                        {r.isAuto && (
                          <span className="rounded bg-gray-100 px-1 text-xs text-gray-400">自动</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <span
                          className="text-xs"
                          style={{ color: TYPE_COLORS[r.type] }}
                        >
                          {TYPE_LABELS[r.type] || r.type}
                        </span>
                        <button
                          onClick={() => handleDeleteRelation(r.id)}
                          className="text-xs text-red-400 hover:text-red-600"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 空状态 */}
      {nodes.length === 0 && (
        <div className="rounded-lg border border-dashed border-gray-300 py-12 text-center">
          <p className="text-sm text-gray-400">暂无知识关联数据</p>
          <p className="mt-1 text-xs text-gray-400">点击「自动检测关联」按钮，AI 将分析文档间的语义相似度</p>
        </div>
      )}
    </div>
  );
}

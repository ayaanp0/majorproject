"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  ScrollArea,
  ScrollBar,
} from "@/components/ui/scroll-area";
import { Clock, RefreshCw, Copy, XIcon, GitCompare as Compare, Play } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { renderMermaidDiagram } from "@/lib/mermaid-utils";

interface HistoryEntry {
  role: string;
  content: string;
  diagramSvg?: string;
  diagramCode?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface HistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  messages: HistoryEntry[];
  currentDiagramCode: string;
  onRestore: (code: string) => void;
}

const HistoryDialog: React.FC<HistoryDialogProps> = ({
  open,
  onOpenChange,
  messages,
  currentDiagramCode,
  onRestore,
}) => {
  const { toast } = useToast();
  const [compareMode, setCompareMode] = useState(false);
  const [compareSelection, setCompareSelection] = useState<string[]>([]); // indices
  const [activeEntryIndex, setActiveEntryIndex] = useState<number | null>(null);

  // Diagram entries only (messages with diagramCode), newest first
  const diagramEntries = messages
    .map((m, idx) => ({ ...m, originalIndex: idx }))
    .filter((m) => m.diagramCode)
    .reverse();

  const isSelected = (index: string) => compareSelection.includes(index);
  const isCurrent = (code: string) => code === currentDiagramCode;

  const handleRestore = (code: string) => {
    onRestore(code);
    onOpenChange(false);
    setCompareMode(false);
    setCompareSelection([]);
  };

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code).then(() => {
      toast({ title: "Code Copied", description: "Diagram code copied to clipboard." });
    });
  };

  const handleCompareToggle = (index: string) => {
    if (!compareMode) return;
    if (compareSelection.includes(index)) {
      setCompareSelection(compareSelection.filter((i) => i !== index));
    } else if (compareSelection.length < 2) {
      setCompareSelection([...compareSelection, index]);
    }
  };

  const handleClearCompare = () => {
    setCompareSelection([]);
  };

  const handleUseEntry = (code: string) => {
    handleRestore(code);
  };

  const renderEntry = (entry: HistoryEntry, displayIndex: number) => {
    const originalIndex = (entry as any).originalIndex;
    const key = String(originalIndex ?? displayIndex);
    const selected = isSelected(key);
    const isCurr = isCurrent(entry.diagramCode || "");
    const hasDiagram = !!entry.diagramCode;
    const date = entry.createdAt || entry.updatedAt;
    const dateStr = date ? new Date(date).toLocaleString() : "Unknown";

    return (
      <div
        key={key}
        className={`border rounded-lg p-3 mb-2 flex flex-col gap-2 cursor-pointer group ${
          selected ? "ring-2 ring-primary bg-primary/5" : "bg-muted/30 hover:bg-muted/50"
        } ${isCurr ? "border-primary/50 bg-primary/10" : ""}`}
        onClick={() => {
          if (compareMode) {
            handleCompareToggle(key);
          } else if (hasDiagram) {
            setActiveEntryIndex(displayIndex);
          }
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {compareMode ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleCompareToggle(key);
                }}
                className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                  selected ? "bg-primary text-primary-foreground" : "bg-background text-foreground"
                }`}
              >
                {selected ? (
                  <Compare className="h-3 w-3 text-primary-foreground" />
                ) : (
                  <Compare className="h-3 w-3 text-foreground" />
                )}
              </button>
            ) : (
              <div className="w-5 h-5 rounded-full border flex items-center justify-center text-xs">
                {displayIndex + 1}
              </div>
            )}
            <div>
              <p className="text-sm font-medium text-foreground truncate">
                {entry.content || "Diagram revision"}
              </p>
              <p className="text-xs text-muted-foreground truncate">{dateStr}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {isCurr && (
              <Badge variant="secondary" className="text-xs">Current</Badge>
            )}
            {hasDiagram && (
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopy(entry.diagramCode!);
                }}
                className="h-7 w-7 p-1"
              >
                <Copy className="h-4 w-4" />
              </Button>
            )}
            {!compareMode && hasDiagram && (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRestore(entry.diagramCode!);
                }}
                className="h-7 px-2 text-xs"
              >
                Restore
              </Button>
            )}
          </div>
        </div>

        {activeEntryIndex === displayIndex && hasDiagram && (
          <div className="mt-2 p-2 bg-background border rounded overflow-hidden flex flex-col">
            <CardHeader className="p-2 border-b">
              <CardTitle className="text-xs">Preview</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div
                id={`history-preview-${displayIndex}`}
                className="h-48 w-full overflow-auto border rounded bg-background"
              />
            </CardContent>
          </div>
        )}
      </div>
    );
  };

  // Render previews for active entries
  useEffect(() => {
    if (activeEntryIndex !== null && diagramEntries[activeEntryIndex]?.diagramCode) {
      renderMermaidDiagram(
        `history-preview-${activeEntryIndex}`,
        diagramEntries[activeEntryIndex].diagramCode!
      );
    }
  }, [activeEntryIndex, diagramEntries]);

  const compareView = compareMode && compareSelection.length === 2 ? (
    <div className="mt-4 border-t pt-4">
      <div className="flex gap-2 mb-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handleClearCompare}
          className="flex-1"
        >
          <XIcon className="mr-2 h-4 w-4" /> Clear Comparison
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {compareSelection.map((key) => {
          const entry = diagramEntries.find(
            (e) => String((e as any).originalIndex ?? -1) === key
          );
          if (!entry) return null;
          return (
            <div key={key} className="flex flex-col gap-2 border rounded-lg p-3 bg-muted/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-primary">{entry.content || "Revision"}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRestore(entry.diagramCode!);
                  }}
                  className="h-6 px-1"
                >
                  <Play className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex-1 min-h-[200px] overflow-auto border rounded bg-background p-2 text-xs font-mono">
                {entry.diagramCode || "No diagram code"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full max-w-2xl max-h-[85vh] p-0">
        <DialogTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" /> Diagram History
        </DialogTitle>
        <DialogDescription>
          Browse, restore, or compare previous diagram revisions from your conversation.
        </DialogDescription>
        <div className="p-4 flex flex-col h-full">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCompareMode(!compareMode)}
                disabled={diagramEntries.length === 0}
                className="flex items-center gap-1"
              >
                {compareMode ? <XIcon className="h-4 w-4" /> : <Compare className="h-4 w-4" />}
                {compareMode ? "Exit Compare" : "Compare Mode"}
              </Button>
              <Badge variant="secondary">{diagramEntries.length} revision(s)</Badge>
            </div>
          </div>

          {compareMode && compareSelection.length > 0 && compareSelection.length < 2 && (
            <div className="mb-3 p-2 bg-blue/50 border border-blue/200 rounded text-xs text-blue-900">
              Select one more revision to compare.
            </div>
          )}

          <ScrollArea className="flex-1 max-h-[500px]">
            <ScrollBar />
            <div className="space-y-0">
              {diagramEntries.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Clock className="mx-auto h-8 w-8 mb-2 opacity-50" />
                  <p>No diagram revisions found.</p>
                </div>
              ) : (
                diagramEntries.map((entry, i) => renderEntry(entry, i))
              )}
            </div>
          </ScrollArea>

          {compareView}
        </div>
        <DialogClose asChild>
          <Button variant="ghost" size="icon" className="absolute right-4 top-4">
            <XIcon className="h-5 w-5" />
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
};

export default HistoryDialog;

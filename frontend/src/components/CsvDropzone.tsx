// Structured after 21st.dev File Upload (id 47300) & CSV Drag-and-Drop (id 18121)
// Harmonized to project shadcn tokens and banking aesthetics.
import * as React from "react";
import { Database, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CsvDropzoneProps {
  onFileSelected: (filename: string, csvText: string) => void;
  onLoadDemo: () => void;
  isLoading?: boolean;
  activeFilename?: string | null;
  onClear?: () => void;
}

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB safety cap for browser -> Streamlit bridge

export function CsvDropzone({
  onFileSelected,
  onLoadDemo,
  isLoading = false,
  activeFilename,
  onClear,
}: CsvDropzoneProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const processFile = React.useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      setLocalError(null);
      if (!file.name.toLowerCase().endsWith(".csv") && !file.type.includes("csv") && !file.type.includes("text")) {
        setLocalError("Please upload a CSV file (.csv) with comma or semicolon delimiters.");
        return;
      }
      if (file.size > MAX_BYTES) {
        setLocalError("File exceeds the 12 MB upload limit. Split large lists or sample rows first.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        if (!text.trim()) {
          setLocalError("Selected CSV file appears empty.");
          return;
        }
        onFileSelected(file.name, text);
      };
      reader.onerror = () => {
        setLocalError("Unable to read the selected file. Check file permissions and try again.");
      };
      reader.readAsText(file);
    },
    [onFileSelected],
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isLoading) return;
    processFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="space-y-2.5">
      <div
        role="region"
        aria-label="Campaign CSV Upload"
        onDragOver={(e) => {
          e.preventDefault();
          if (!isLoading) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={cn(
          "relative flex flex-col items-center justify-between gap-5 rounded-xl border border-dashed bg-card px-6 py-7 text-center transition-all sm:flex-row sm:text-left",
          isDragging
            ? "border-primary bg-accent/60 ring-2 ring-primary/15"
            : "border-slate-300/90 hover:border-slate-400",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="Choose CSV file"
          onChange={(e) => {
            processFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <div className="flex flex-col items-center gap-3.5 sm:flex-row">
          <div
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors",
              isDragging
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-muted/70 text-foreground/80",
            )}
          >
            {isLoading ? (
              <Loader2 className="size-5 animate-spin text-primary" />
            ) : activeFilename ? (
              <FileSpreadsheet className="size-5 text-primary" />
            ) : (
              <Upload className="size-5" />
            )}
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <p className="text-sm font-semibold text-foreground">
                {activeFilename ? `Active file: ${activeFilename}` : "Drop campaign leads CSV here"}
              </p>
              {activeFilename && onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3" />
                  Clear
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Auto-detects <code className="rounded bg-muted px-1 py-0.5 text-[11px]">;</code> or{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-[11px]">,</code> separators · 15 pre-call
              columns · <code className="rounded bg-muted px-1 py-0.5 text-[11px]">duration</code> &amp;{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-[11px]">y</code> automatically excluded
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:shrink-0">
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={isLoading}
            onClick={() => inputRef.current?.click()}
            className="h-9 gap-1.5 px-4 shadow-xs"
          >
            <Upload className="size-3.5" />
            Choose CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={onLoadDemo}
            className="h-9 gap-1.5 bg-card px-4"
          >
            <Database className="size-3.5 text-primary" />
            Load Demo Campaign
          </Button>
        </div>
      </div>

      {localError && (
        <p className="text-xs font-medium text-destructive" role="alert">
          {localError}
        </p>
      )}
    </div>
  );
}

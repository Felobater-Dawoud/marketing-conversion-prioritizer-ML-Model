import * as React from "react";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CsvDropzoneProps {
  onFileSelected: (filename: string, csvText: string) => void;
  isLoading?: boolean;
}

const MAX_BYTES = 12 * 1024 * 1024;

export function CsvDropzone({ onFileSelected, isLoading = false }: CsvDropzoneProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const processFile = React.useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      setLocalError(null);
      if (
        !file.name.toLowerCase().endsWith(".csv") &&
        !file.type.includes("csv") &&
        !file.type.includes("text")
      ) {
        setLocalError("Upload a valid .csv file with comma or semicolon delimiters.");
        return;
      }
      if (file.size > MAX_BYTES) {
        setLocalError("File exceeds the 12 MB upload cap. Split large exports before scoring.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        if (!text.trim()) {
          setLocalError("The selected CSV file is empty.");
          return;
        }
        onFileSelected(file.name, text);
      };
      reader.onerror = () => {
        setLocalError("Could not read the selected file.");
      };
      reader.readAsText(file);
    },
    [onFileSelected],
  );

  return (
    <div className="space-y-2.5">
      <div
        role="region"
        aria-label="Campaign CSV upload dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          if (!isLoading) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
          if (!isLoading) processFile(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-9 text-center transition-colors",
          isDragging
            ? "border-zinc-900 bg-zinc-50"
            : "border-zinc-300 bg-white hover:border-zinc-400",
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

        <div className="flex size-10 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700">
          {isLoading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
        </div>

        <div className="space-y-1">
          <p className="text-sm font-medium text-zinc-900">
            Drag &amp; drop a campaign CSV, or browse files
          </p>
          <p className="text-xs text-zinc-500">
            Auto-detects <code className="font-mono text-[11px] text-zinc-800">;</code> or{" "}
            <code className="font-mono text-[11px] text-zinc-800">,</code> delimiters · 15 pre-call columns ·{" "}
            <code className="font-mono text-[11px] text-zinc-800">duration</code> and{" "}
            <code className="font-mono text-[11px] text-zinc-800">y</code> stripped automatically
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={isLoading}
          onClick={() => inputRef.current?.click()}
          className="mt-1 h-8 bg-zinc-900 px-4 text-xs text-white hover:bg-zinc-800"
        >
          Browse CSV
        </Button>
      </div>

      {localError && (
        <p className="text-xs font-medium text-[var(--sem-neg)]" role="alert">
          {localError}
        </p>
      )}
    </div>
  );
}

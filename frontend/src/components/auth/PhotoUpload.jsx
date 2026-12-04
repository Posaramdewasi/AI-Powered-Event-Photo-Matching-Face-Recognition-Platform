import { useEffect, useState } from "react";
import { Camera, CheckCircle2, Upload, X } from "lucide-react";

export default function PhotoUpload({ file, onFileSelect, label = "Reference Selfie" }) {
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected) {
      onFileSelect(selected);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs uppercase tracking-wider text-stone">{label}</label>
        {file && (
          <button
            type="button"
            onClick={() => onFileSelect(null)}
            className="flex items-center gap-1 text-xs text-stone hover:text-terracotta transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>

      <label className="group relative flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-obsidian/60 p-6 text-center hover:border-gold/60 transition-colors">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleChange}
          className="hidden"
        />

        {previewUrl ? (
          <div className="flex flex-col items-center gap-3">
            <img
              src={previewUrl}
              alt="Reference selfie preview"
              className="h-32 w-32 rounded-full object-cover border-2 border-gold/70 shadow-lg"
            />
            <div className="flex items-center gap-1.5 text-xs text-gold">
              <CheckCircle2 className="h-4 w-4" />
              <span>{file.name}</span>
            </div>
            <span className="text-[11px] text-stone">Click to choose a different photo</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-hairline bg-surface text-gold group-hover:border-gold/50 transition-colors">
              <Camera className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-ivory flex items-center justify-center gap-1.5">
                <Upload className="h-4 w-4 text-gold" />
                Upload a clear front-facing selfie
              </p>
              <p className="text-xs text-stone">
                JPEG, PNG, or WEBP up to 10 MB
              </p>
            </div>
          </div>
        )}
      </label>

      <div className="grid grid-cols-3 gap-2 rounded-lg border border-hairline bg-obsidian/50 p-3 text-[11px] text-stone">
        <div>• Good front lighting</div>
        <div>• No dark sunglasses</div>
        <div>• Single person only</div>
      </div>
    </div>
  );
}


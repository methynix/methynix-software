import { useRef, useState } from "react";
import apiClient from "../../api/apiClient";
import { useUI } from "../../context/UIContext";

const MAX_MB = 500;

// Uploads straight from the browser to R2 with a signed URL, with progress.
export const VideoUpload = ({ label = "Video", value = "", onChange }) => {
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);
  const { showToast } = useUI();

  const put = (url, file) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.setRequestHeader("Content-Type", file.type);
      xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}).`)));
      xhr.onerror = () => reject(new Error("Upload blocked. Check the R2 bucket CORS rule allows PUT from this site."));
      xhr.send(file);
    });

  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("video/")) return showToast("Please choose a video file (MP4 recommended).", "error");
    if (file.size > MAX_MB * 1024 * 1024) return showToast(`Video is too large. Maximum is ${MAX_MB}MB.`, "error");
    setProgress(0);
    try {
      const res = await apiClient.post("/admin/animations/upload-url", { filename: file.name, contentType: file.type });
      const { uploadUrl, url } = res.data.data;
      await put(uploadUrl, file);
      onChange(url);
      showToast("Video uploaded.");
    } catch (err) {
      showToast(err.response?.data?.message || err.message, "error");
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      <span className="text-xs font-medium text-dim">{label}</span>
      <input ref={inputRef} type="file" accept="video/*" onChange={choose} className="hidden" />
      {value ? (
        <div className="rounded-xl border border-line bg-ink/60 p-3 space-y-2">
          <video src={value} controls preload="metadata" className="w-full max-h-48 rounded-lg bg-black" />
          <div className="flex gap-2">
            <button type="button" onClick={() => inputRef.current?.click()} disabled={progress !== null} className="text-xs px-2.5 py-1 rounded bg-raised border border-line hover:border-accent">
              {progress !== null ? `Uploading ${progress}%` : "Replace video"}
            </button>
            <button type="button" onClick={() => onChange("")} disabled={progress !== null} className="text-xs px-2.5 py-1 text-red-300 hover:text-red-200">
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => progress === null && inputRef.current?.click()}
          className="border-2 border-dashed border-line hover:border-accent rounded-xl p-6 text-center cursor-pointer bg-ink/40"
        >
          {progress !== null ? (
            <>
              <div className="h-2 rounded bg-raised overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${progress}%` }} /></div>
              <p className="text-sm text-dim mt-2">Uploading to Cloudflare R2… {progress}%</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium">Click to choose a video</p>
              <p className="text-xs text-faint">MP4 (H.264) up to {MAX_MB}MB</p>
            </>
          )}
        </div>
      )}
    </div>
  );
};

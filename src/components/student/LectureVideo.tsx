"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/components/api";
import {
  SpinnerIcon,
  AlertTriangleIcon,
  ClockIcon,
} from "@/components/ui/icons";

interface VideoToken {
  lectureId: string;
  title: string;
  provider: "mock" | "bunny";
  kind: "mp4" | "iframe";
  url: string;
  expiresAt: string | null;
}

type State = "loading" | "ready" | "processing" | "error";

/**
 * Fetches a SHORT-LIVED playback token on mount (never a permanent link) and
 * renders the right player: a plain <video> for kind "mp4", an <iframe> for the
 * embedded Bunny player (kind "iframe"). Handles the not-yet-uploaded (409) and
 * failure (404) paths explicitly.
 */
export function LectureVideo({ lectureId }: { lectureId: string }) {
  const [state, setState] = useState<State>("loading");
  const [token, setToken] = useState<VideoToken | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await apiFetch<VideoToken>(
        `/api/lectures/${lectureId}/video-token`,
      );
      if (!active) return;
      if (res.ok) {
        setToken(res.data);
        setState("ready");
      } else if (res.code === "VIDEO_NOT_READY") {
        setState("processing");
      } else {
        setState("error");
      }
    })();
    return () => {
      active = false;
    };
  }, [lectureId]);

  return (
    <div className="graph-paper-fine relative aspect-video w-full overflow-hidden rounded-xl border border-hairline bg-ink">
      {state === "ready" && token ? (
        token.kind === "mp4" ? (
          <video
            src={token.url}
            controls
            controlsList="nodownload noplaybackrate"
            disablePictureInPicture
            playsInline
            className="absolute inset-0 h-full w-full bg-ink"
          />
        ) : (
          <iframe
            src={token.url}
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            title={token.title}
            className="absolute inset-0 h-full w-full border-0"
          />
        )
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-paper/80">
          {state === "loading" && (
            <>
              <SpinnerIcon size={30} className="animate-spin text-paper/70" />
              <p className="text-[0.85rem] text-paper/70">جارٍ تجهيز المشغّل…</p>
            </>
          )}
          {state === "processing" && (
            <>
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
                <ClockIcon size={26} />
              </span>
              <p className="text-[0.9rem] font-medium text-paper">الفيديو قيد المعالجة</p>
              <p className="max-w-xs text-[0.8rem] leading-relaxed text-paper/60">
                يجري تجهيز فيديو هذه المحاضرة. عاوِد المحاولة بعد قليل.
              </p>
            </>
          )}
          {state === "error" && (
            <>
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-paper/80">
                <AlertTriangleIcon size={26} />
              </span>
              <p className="text-[0.9rem] font-medium text-paper">تعذّر تحميل الفيديو</p>
              <p className="max-w-xs text-[0.8rem] leading-relaxed text-paper/60">
                حدث خطأ أثناء تجهيز المشاهدة. حدِّث الصفحة، وإن تكرّر الأمر تواصَل مع الأستاذ.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

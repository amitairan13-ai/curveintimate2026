import { parseVideo } from "@/lib/size-guide";

/** `fill` covers the parent box (e.g. the 3:4 product gallery; suits vertical phone videos). Plays a YouTube link (privacy-enhanced embed) or a video file we host. Renders nothing for a bad link. */
export function VideoPlayer({ src, title, fill = false, className = "" }: { src: string | null | undefined; title: string; fill?: boolean; className?: string }) {
  const v = parseVideo(src);
  if (!v) return null;
  return (
    <div className={`${fill ? "absolute inset-0" : "relative aspect-video w-full"} overflow-hidden bg-ink ${className}`}>
      {v.kind === "youtube" ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1`}
          title={title}
          loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full border-0"
        />
      ) : (
        <video src={v.url} controls playsInline preload="metadata" className="absolute inset-0 size-full object-contain" aria-label={title}>
          <a href={v.url}>Watch the video</a>
        </video>
      )}
    </div>
  );
}

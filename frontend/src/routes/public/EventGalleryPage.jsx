import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Download,
  Heart,
  Loader2,
  Maximize2,
  PackageCheck,
  X,
} from "lucide-react";
import Navbar from "../../components/ui/Navbar";
import { useAuth } from "../../context/AuthContext";
import { eventService } from "../../services/eventService";

export default function EventGalleryPage() {
  const { id: eventId } = useParams();
  const { accessToken } = useAuth();

  const [event, setEvent] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [filterLikedOnly, setFilterLikedOnly] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");

    Promise.all([eventService.getEventById(eventId), eventService.getMyPhotos(eventId)])
      .then(([eventData, matchedPhotos]) => {
        if (!mounted) return;
        setEvent(eventData);
        setPhotos(matchedPhotos || []);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [eventId]);

  const handleToggleLike = async (photo) => {
    const nextLiked = !photo.is_liked;
    setPhotos((prev) =>
      prev.map((p) => (p.photo_id === photo.photo_id ? { ...p, is_liked: nextLiked } : p))
    );
    if (lightboxPhoto?.photo_id === photo.photo_id) {
      setLightboxPhoto((prev) => (prev ? { ...prev, is_liked: nextLiked } : null));
    }

    try {
      await eventService.toggleLike(eventId, photo.photo_id, nextLiked);
    } catch {
      // Revert on failure
      setPhotos((prev) =>
        prev.map((p) => (p.photo_id === photo.photo_id ? { ...p, is_liked: !nextLiked } : p))
      );
    }
  };

  const handleDownloadAll = async () => {
    setDownloadingZip(true);
    try {
      const targetIds = filterLikedOnly
        ? visiblePhotos.map((p) => p.photo_id)
        : null;
      await eventService.downloadAllAsZip(eventId, targetIds);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadingZip(false);
    }
  };

  const visiblePhotos = filterLikedOnly ? photos.filter((p) => p.is_liked) : photos;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-6">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-stone hover:text-gold transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Events
            </Link>
            <h1 className="mt-2 font-display text-4xl font-semibold text-ivory">
              {event?.name || "Your Personal Gallery"}
            </h1>
            {event?.description && (
              <p className="mt-1 text-sm text-stone">{event.description}</p>
            )}
          </div>

          {!loading && photos.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setFilterLikedOnly((prev) => !prev)}
                className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs uppercase tracking-wider transition-colors ${
                  filterLikedOnly
                    ? "border-gold bg-gold/15 text-gold"
                    : "border-hairline text-stone hover:text-ivory"
                }`}
              >
                <Heart className="h-3.5 w-3.5" />
                Favorites ({photos.filter((p) => p.is_liked).length})
              </button>

              <button
                type="button"
                onClick={handleDownloadAll}
                disabled={downloadingZip || visiblePhotos.length === 0}
                className="flex items-center gap-2 rounded-full bg-gold px-5 py-2 text-xs font-medium uppercase tracking-wider text-obsidian hover:bg-gold/90 disabled:opacity-60 transition-colors"
              >
                {downloadingZip ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PackageCheck className="h-3.5 w-3.5" />
                )}
                {downloadingZip ? "Packaging ZIP..." : "Download All as ZIP"}
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-terracotta/50 bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="aspect-[4/5] rounded-xl shimmer-skeleton" />
            ))}
          </div>
        ) : visiblePhotos.length === 0 ? (
          <div className="mt-16 rounded-2xl lounge-card p-12 text-center max-w-lg mx-auto">
            <p className="font-display text-2xl text-ivory">No Matched Photos Yet</p>
            <p className="mt-2 text-sm text-stone leading-relaxed">
              {filterLikedOnly
                ? "You haven't favorited any photos in this event yet."
                : "We haven't found any photos of you in this event yet. Check back soon if the photographer is still uploading!"}
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePhotos.map((photo, index) => {
              const streamUrl = eventService.getPhotoStreamUrl(
                eventId,
                photo.photo_id,
                accessToken
              );
              const downloadUrl = eventService.getPhotoDownloadUrl(
                eventId,
                photo.photo_id,
                accessToken
              );

              return (
                <motion.div
                  key={photo.photo_id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(index * 0.04, 0.4) }}
                  className="group relative overflow-hidden rounded-xl border border-hairline bg-surface"
                >
                  <div
                    onClick={() => setLightboxPhoto(photo)}
                    className="aspect-[4/5] cursor-pointer overflow-hidden bg-obsidian"
                  >
                    <img
                      src={streamUrl}
                      alt={photo.file_name || "Matched event photo"}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2.5 border-t border-hairline">
                    <span className="text-xs font-mono text-stone tabular-nums">
                      Match {(photo.similarity_score * 100).toFixed(0)}%
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Preview full photo"
                        onClick={() => setLightboxPhoto(photo)}
                        className="rounded-lg p-1.5 text-stone hover:text-ivory transition-colors"
                      >
                        <Maximize2 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        aria-label="Favorite photo"
                        onClick={() => handleToggleLike(photo)}
                        className={`rounded-lg p-1.5 transition-colors ${
                          photo.is_liked
                            ? "text-gold"
                            : "text-stone hover:text-ivory"
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${photo.is_liked ? "fill-gold" : ""}`}
                        />
                      </button>

                      <a
                        href={downloadUrl}
                        download
                        aria-label="Download photo"
                        className="rounded-lg p-1.5 text-stone hover:text-gold transition-colors"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      <AnimatePresence>
        {lightboxPhoto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative max-h-[92vh] max-w-5xl w-full flex flex-col items-center"
            >
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="absolute -top-2 right-0 rounded-full border border-hairline bg-surface p-2 text-ivory hover:border-gold"
              >
                <X className="h-5 w-5" />
              </button>

              <img
                src={eventService.getPhotoStreamUrl(
                  eventId,
                  lightboxPhoto.photo_id,
                  accessToken
                )}
                alt="Full resolution preview"
                className="max-h-[80vh] w-auto rounded-xl object-contain border border-hairline"
              />

              <div className="mt-4 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleToggleLike(lightboxPhoto)}
                  className="flex items-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-xs uppercase tracking-wider text-ivory hover:border-gold"
                >
                  <Heart
                    className={`h-4 w-4 ${
                      lightboxPhoto.is_liked ? "fill-gold text-gold" : ""
                    }`}
                  />
                  {lightboxPhoto.is_liked ? "Favorited" : "Favorite"}
                </button>
                <a
                  href={eventService.getPhotoDownloadUrl(
                    eventId,
                    lightboxPhoto.photo_id,
                    accessToken
                  )}
                  download
                  className="flex items-center gap-2 rounded-full bg-gold px-5 py-2 text-xs font-medium uppercase tracking-wider text-obsidian"
                >
                  <Download className="h-4 w-4" />
                  Download Original
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}


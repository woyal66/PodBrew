import { useQuery } from "@tanstack/react-query";
import { Newspaper, Play, Pause } from "lucide-react";
import type { GeneratedPodcast } from "@shared/schema";
import { Card } from "@/components/ui/card";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";

interface TodaysEdition {
  id: string;
  category: string;
  label: string;
  editionDate: string;
  podcast: GeneratedPodcast;
}

/** Rail of today's shared news editions; plays through the global player. */
export function TodaysEditions() {
  const { data: editions = [], isLoading } = useQuery<TodaysEdition[]>({
    queryKey: ["/api/editions/today"],
    staleTime: 5 * 60_000,
  });
  const { state, play, pause, isCurrentPodcast } = useAudioPlayer();

  if (isLoading) return null;

  return (
    <section data-testid="todays-editions" aria-labelledby="todays-editions-heading" className="space-y-2">
      <h2 id="todays-editions-heading" className="flex items-center gap-2 text-lg font-semibold">
        <Newspaper className="h-5 w-5 text-primary" />
        Today's editions
      </h2>
      {editions.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="text-no-editions">
          Today's news editions arrive each morning at 5:00.
        </p>
      ) : (
        <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-1 -mx-1 px-1">
          {editions.map((edition) => {
            const playing = isCurrentPodcast(edition.podcast.id) && state.isPlaying;
            return (
              <Card
                key={edition.id}
                className="shrink-0 w-40 sm:w-48 p-3 flex flex-col gap-2 cursor-pointer hover-elevate"
                onClick={() => (playing ? pause() : play(edition.podcast, false, true))}
                role="button"
                aria-label={`${playing ? "Pause" : "Play"} ${edition.label} edition`}
                data-testid={`edition-card-${edition.category}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{edition.label}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4 ml-0.5" fill="currentColor" />}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {edition.podcast.title || edition.podcast.topic.split("\n")[0]}
                </p>
                <p className="text-xs text-muted-foreground">{edition.podcast.duration}</p>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

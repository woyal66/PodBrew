import { useQuery, useMutation } from "@tanstack/react-query";
import { Car, Copy, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

/** The user's private podcast feed URL for Apple Podcasts, Spotify, Android Auto and CarPlay. */
export function CarFeedCard() {
  const { toast } = useToast();
  const { data } = useQuery<{ url: string }>({ queryKey: ["/api/feed"] });

  const regenerate = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/feed/regenerate")).json(),
    onSuccess: (result: { url: string }) => {
      queryClient.setQueryData(["/api/feed"], result);
      toast({ title: "New feed link created", description: "Add the new link to your podcast app. The old one no longer works." });
    },
    onError: () => toast({ title: "Couldn't create a new link", variant: "destructive" }),
  });

  const copy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.url);
      toast({ title: "Feed link copied" });
    } catch {
      toast({ title: "Couldn't copy", description: "Select the link and copy it manually.", variant: "destructive" });
    }
  };

  return (
    <Card className="divide-y divide-border/50" data-testid="card-car-feed">
      <div className="p-4 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 shrink-0">
          <Car className="h-4 w-4 text-primary" />
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold">Listen in the car</h3>
          <p className="text-sm text-muted-foreground">
            Add this private link to Apple Podcasts, Spotify or Pocket Casts to hear your editions and podcasts through CarPlay or Android Auto. Keep it to yourself.
          </p>
        </div>
      </div>
      <div className="p-4 space-y-3">
        <div className="flex gap-2">
          <Input
            readOnly
            value={data?.url ?? "Loading…"}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 font-mono text-xs"
            aria-label="Private feed link"
            data-testid="car-feed-url"
          />
          <Button variant="outline" onClick={copy} disabled={!data} className="shrink-0" data-testid="button-copy-feed">
            <Copy className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Copy</span>
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {data && (
            <Button asChild variant="secondary" size="sm" data-testid="link-apple-podcasts">
              <a href={`podcast://${data.url.replace(/^https?:\/\//, "")}`}>Open in Apple Podcasts</a>
            </Button>
          )}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" disabled={regenerate.isPending} data-testid="button-regenerate-feed">
                <RefreshCw className="h-4 w-4 mr-2" />
                New link
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Create a new feed link?</AlertDialogTitle>
                <AlertDialogDescription>
                  The current link stops working straight away. Use this if you shared it by mistake, then add the new link to your podcast app.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => regenerate.mutate()} data-testid="button-confirm-regenerate-feed">
                  Create new link
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </Card>
  );
}

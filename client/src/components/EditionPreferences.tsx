import { useQuery, useMutation } from "@tanstack/react-query";
import { Newspaper } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface EditionPrefs {
  categories: string[];
  available: { id: string; label: string }[];
}

/** Toggles for which daily editions appear in the user's car feed. */
export function EditionPreferences() {
  const { toast } = useToast();
  const { data } = useQuery<EditionPrefs>({ queryKey: ["/api/editions/preferences"] });

  const save = useMutation({
    mutationFn: async (categories: string[]) => {
      const res = await apiRequest("PUT", "/api/editions/preferences", { categories });
      return res.json();
    },
    onMutate: async (categories) => {
      const previous = queryClient.getQueryData<EditionPrefs>(["/api/editions/preferences"]);
      if (previous) queryClient.setQueryData(["/api/editions/preferences"], { ...previous, categories });
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(["/api/editions/preferences"], context.previous);
      toast({ title: "Couldn't save", description: "Your edition choices were not saved. Try again.", variant: "destructive" });
    },
  });

  if (!data) return null;

  const toggle = (id: string, on: boolean) => {
    const next = on ? [...data.categories, id] : data.categories.filter((c) => c !== id);
    save.mutate(data.available.map((a) => a.id).filter((c) => next.includes(c)));
  };

  return (
    <Card className="divide-y divide-border/50" data-testid="card-edition-preferences">
      <div className="p-4 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 shrink-0">
          <Newspaper className="h-4 w-4 text-primary" />
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold">Daily editions</h3>
          <p className="text-sm text-muted-foreground">Choose the morning news editions in your car feed.</p>
        </div>
      </div>
      {data.available.map(({ id, label }) => (
        <div key={id} className="p-4 flex items-center justify-between gap-3">
          <Label htmlFor={`edition-toggle-${id}`} className="text-sm">{label}</Label>
          <Switch
            id={`edition-toggle-${id}`}
            checked={data.categories.includes(id)}
            onCheckedChange={(on) => toggle(id, on)}
            data-testid={`edition-toggle-${id}`}
          />
        </div>
      ))}
    </Card>
  );
}

import { Link } from "wouter";
import { LogIn, LogOut, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/auth-context";

/** Top-bar account control: "Sign in" for guests, an account menu when signed in. */
export function AccountButton({ testIdPrefix }: { testIdPrefix: string }) {
  const { user, isLoading, openSignIn, signOut } = useAuth();

  if (isLoading) return null;

  if (!user) {
    return (
      <Button size="sm" onClick={() => openSignIn()} data-testid={`${testIdPrefix}-sign-in`}>
        <LogIn className="h-4 w-4 mr-1.5" />
        Sign in
      </Button>
    );
  }

  const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || "Your account";
  const initial = (user.firstName || user.email || "?").charAt(0).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu" data-testid={`${testIdPrefix}-account-menu`}>
          <Avatar className="h-8 w-8">
            {user.profileImageUrl && <AvatarImage src={user.profileImageUrl} alt="" />}
            <AvatarFallback className="text-xs">{initial}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <p className="text-sm font-medium truncate">{name}</p>
          {user.email && <p className="text-xs text-muted-foreground truncate">{user.email}</p>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings" data-testid={`${testIdPrefix}-menu-settings`}>
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => signOut()} data-testid={`${testIdPrefix}-menu-sign-out`}>
          <LogOut className="h-4 w-4 mr-2" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

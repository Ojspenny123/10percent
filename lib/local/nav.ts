import { describeFailure } from "@/lib/failure";

/** Stands in for the server's redirect: the action stops, then the page moves. */
export class Redirect extends Error {
  constructor(readonly url: string) {
    super("redirect");
    this.name = "Redirect";
  }
}

export function redirect(url: string): never {
  throw new Redirect(url);
}

type Go = (url: string) => void;
let go: Go | null = null;

export function registerNavigator(next: Go | null): void {
  go = next;
}

export function navigate(url: string): void {
  if (go) go(url);
  else window.location.assign(url);
}

let working = false;
export const isWorking = () => working;

/**
 * Wraps a form action: lets the "working" screen paint first, ignores a second press while one is
 * running, and turns a redirect into a page change.
 */
export function nav<A extends unknown[]>(run: (...args: A) => Promise<void>): (...args: A) => Promise<void> {
  return async (...args: A) => {
    if (working) return;
    working = true;
    try {
      await new Promise((resolve) => setTimeout(resolve, 40));
      await run(...args);
    } catch (error) {
      if (error instanceof Redirect) {
        navigate(error.url);
        return;
      }
      // Anything unexpected becomes a plain line on the page the player was on.
      const message = describeFailure(error);
      navigate(`${window.location.pathname}?${new URLSearchParams({ error: message, saveError: message }).toString()}`);
    } finally {
      working = false;
    }
  };
}
